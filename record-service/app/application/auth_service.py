"""회원 구역 비즈니스 흐름: 임차인 앱 로그인, 임대인 웹 로그인 연결, 요청 로그인 확인."""

from ..domain import auth_rules
from ..domain.models import Member
from .models import (
    ErrorCode,
    FieldError,
    LandlordCallbackResult,
    RecordError,
    TenantLoginRequest,
    TenantLoginResponse,
)
from .ports import (
    AlertPort,
    AuthTokenPort,
    ClockPort,
    IdentityProviderPort,
    IdGeneratorPort,
    MemberRepositoryPort,
    RecordRepositoryPort,
)

LOGIN_REQUIRED_MESSAGE = "로그인해야 기록을 시작할 수 있어요"


class AuthService:
    """카카오 로그인 확인과 회원 찾기·만들기, 서비스 로그인 정보 발급·확인을 맡음.

    포트 구현체는 생성자로 받으며 직접 만들지 않음. 조립은 app/bootstrap.py가 담당함.
    """

    def __init__(
        self,
        identity: IdentityProviderPort,
        members: MemberRepositoryPort,
        records: RecordRepositoryPort,
        tokens: AuthTokenPort,
        clock: ClockPort,
        ids: IdGeneratorPort,
        alerts: AlertPort,
        app_redirect_uri: str,
        landlord_policy_version: str,
    ):
        self.identity, self.members, self.records = identity, members, records
        self.tokens, self.clock, self.ids, self.alerts = tokens, clock, ids, alerts
        self.app_redirect_uri, self.landlord_policy_version = app_redirect_uri, landlord_policy_version

    def login_tenant(self, request: TenantLoginRequest) -> TenantLoginResponse:
        """임차인 앱 카카오 로그인. 동의 확인 → 돌아올 주소 확인 → 카카오 확인 → 회원 찾기·만들기 → 토큰 발급.

        예외: 14세 미만 UNDER_AGE_14, 동의 누락 CONSENT_REQUIRED, 돌아올 주소 불일치 VALIDATION_FAILED(400),
            카카오 확인 실패 KAKAO_AUTH_FAILED(401), 카카오 장애 IDP_UNAVAILABLE(503, 실패 알림을 비동기로 보냄).
        """
        consent = auth_rules.check_consent(request.consent.privacy_agreed, request.consent.over14_confirmed)
        if consent is auth_rules.ConsentIssue.UNDER_AGE:
            raise RecordError(ErrorCode.UNDER_AGE_14, "만 14세 이상만 사용할 수 있어요")
        if consent is auth_rules.ConsentIssue.NO_CONSENT:
            raise RecordError(ErrorCode.CONSENT_REQUIRED, "개인정보 수집에 동의해 주세요")
        if request.redirect_uri != self.app_redirect_uri:
            raise RecordError(
                ErrorCode.VALIDATION_FAILED,
                "입력값을 확인해 주세요",
                field_errors=[FieldError(field="redirectUri", reason="앱에 등록된 돌아올 주소와 달라요")],
            )
        try:
            account_no = self.identity.exchange_app_code(request.authorization_code, request.redirect_uri)
        except RecordError as error:
            self._alert_identity_failure(error)
            if error.code is ErrorCode.KAKAO_AUTH_FAILED:
                raise RecordError(
                    ErrorCode.KAKAO_AUTH_FAILED, LOGIN_REQUIRED_MESSAGE, trace_id=error.trace_id
                ) from error
            raise
        member = self._find_or_create_member(account_no, request.consent.policy_version)
        issued = self.tokens.issue(member.member_id)
        records = self.records.find_records_by_owner(member.member_id)
        draft = next((r for r in records if r.move_in_confirmed_at is None), None)
        next_screen = auth_rules.decide_next_screen(draft is not None, any(r.move_in_confirmed_at for r in records))
        return TenantLoginResponse(
            access_token=issued.token,
            token_type="Bearer",
            expires_in=issued.expires_in,
            member_id=member.member_id,
            next_screen=next_screen,
            draft_record_id=draft.record_id if draft else None,
        )

    def handle_landlord_callback(
        self, code: str | None, state: str, error: str | None, nonce_cookie: str | None
    ) -> LandlordCallbackResult:
        """임대인 웹 로그인 돌아오기. 성공이면 로그인 정보를 만들고, 취소·실패·1회용 값 불일치면 login=fail로 돌려보냄.

        예외: state 모양이 다르면(위조 값) RecordError(VALIDATION_FAILED, 400). 그 밖의 실패는 예외 없이 결과로 알림.
        """
        parsed = auth_rules.parse_landlord_state(state)
        if parsed is None:
            raise RecordError(
                ErrorCode.VALIDATION_FAILED,
                "입력값을 확인해 주세요",
                field_errors=[FieldError(field="state", reason="돌아올 화면 값 모양이 달라요")],
            )
        fail = LandlordCallbackResult(auth_rules.landlord_redirect_path(parsed.link_token, False), None, 0)
        if error or not code or nonce_cookie != parsed.nonce:
            return fail
        try:
            account_no = self.identity.exchange_web_code(code)
        except RecordError as identity_error:
            self._alert_identity_failure(identity_error)
            return fail
        member = self._find_or_create_member(account_no, self.landlord_policy_version)
        issued = self.tokens.issue(member.member_id)
        return LandlordCallbackResult(
            auth_rules.landlord_redirect_path(parsed.link_token, True), issued.token, issued.expires_in
        )

    def authenticate(self, token: str | None) -> str:
        """요청의 로그인 정보를 확인하고 회원 번호를 돌려줌. 없거나 틀리면 RecordError(UNAUTHENTICATED, 401)."""
        if not token:
            raise RecordError(ErrorCode.UNAUTHENTICATED, "다시 로그인해 주세요")
        return self.tokens.verify(token)

    def _find_or_create_member(self, account_no: str, policy_version: str) -> Member:
        """계정 구분 번호로 회원을 찾고 없으면 만듦(동의 시각은 서비스 시계, 임대인은 로그인 완료 시각)."""
        member = self.members.find_by_kakao_account(account_no)
        if member is not None:
            return member
        now = self.clock.now()
        return self.members.create(Member(self.ids.new_id(), account_no, now, policy_version, now))

    def _alert_identity_failure(self, error: RecordError) -> None:
        """카카오 확인 실패·장애를 팀 메신저로 알림(응답과 무관, 개인정보 없음)."""
        trace_id = error.trace_id or self.ids.new_trace_id()
        error.trace_id = trace_id
        self.alerts.notify_failure("KAKAO_LOGIN_FAILED", trace_id, error.code.value)
