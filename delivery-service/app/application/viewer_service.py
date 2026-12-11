"""임대인 열람 서비스. 링크 열기, 로그인 시작·사건, 열람 기록과 계정 묶기, 본인 미리 보기."""

from ..domain.landing_rules import (
    BINDING_NOTICE,
    LANDLORD_NOTICE,
    LOGIN_GUIDE,
    MEANING_NOTICE,
    SENDER_LABEL,
    is_preview_agent,
    mask_address,
)
from ..domain.link_rules import build_login_state, generate_nonce, is_uuid, is_valid_link_token
from ..domain.models import AccessStep, ShareLink, ViewDecision
from ..domain.view_rules import decide_view
from .models import (
    ConfirmedPhotoSnapshot,
    ConfirmedRecordSnapshot,
    ConfirmedSpaceSnapshot,
    DeliveryError,
    ErrorCode,
    LandlordAdditionView,
    LandlordPhotoView,
    LandlordRecordView,
    LandlordSpaceView,
    LinkLandingResponse,
    LoginEventRequest,
    LoginStartResult,
    ReadScope,
    ServicePolicy,
)
from .ports import ClockPort, DeliveryRepositoryPort, LoginUrlPort, PhotoStoragePort, RecordReaderPort
from .service_support import issue_photo_url, to_response_line

_MAX_BIND_ATTEMPTS = 2


def link_unavailable() -> DeliveryError:
    """없는 링크와 폐기된 링크를 구분하지 않는 공통 오류."""
    return DeliveryError(ErrorCode.LINK_UNAVAILABLE, "열 수 없는 링크예요")


class ViewerService:
    """임대인 열람 구역 유스케이스. 로그인 전 접속은 열람으로 세지 않고 기록 내용을 주지 않음."""

    def __init__(
        self,
        reader: RecordReaderPort,
        repository: DeliveryRepositoryPort,
        storage: PhotoStoragePort,
        clock: ClockPort,
        login_urls: LoginUrlPort,
        policy: ServicePolicy,
    ):
        self.reader = reader
        self.repository = repository
        self.storage = storage
        self.clock = clock
        self.login_urls = login_urls
        self.policy = policy

    def open_share_link(self, token: str, user_agent: str | None) -> LinkLandingResponse:
        """로그인 전 첫 화면 6줄을 돌려줌(집 사진·기록 내용 없음, 동·호수 가림).

        부수효과: 사람 접속이면 '링크 열림' 단계 줄을 쌓음. 카카오톡 자동 미리보기 접속은 쌓지 않음.
        예외: 없는 링크·폐기된 링크·기록 없음은 LINK_UNAVAILABLE(404)임.
        """
        link = self._require_active_link(token)
        snapshot = self.reader.read_confirmed(link.record_id, ReadScope.SUMMARY)
        if snapshot is None:
            raise link_unavailable()
        if not is_preview_agent(user_agent):
            self.repository.append_access_step(link.link_id, AccessStep.LINK_OPENED, None, self.clock.now())
        return LinkLandingResponse(
            senderLabel=SENDER_LABEL,
            maskedAddress=mask_address(snapshot.address, snapshot.addressDetail),
            meaningNotice=MEANING_NOTICE,
            bindingNotice=BINDING_NOTICE,
            landlordNotice=LANDLORD_NOTICE,
            loginGuide=LOGIN_GUIDE,
        )

    def start_landlord_login(self, token: str) -> LoginStartResult:
        """'로그인 버튼 누름' 단계 줄을 쌓고 카카오 이동 주소와 1회용 값을 만듦.

        방법: 돌아올 화면 값은 주소 안(state = 링크 값.1회용 값)에 담음. 1회용 값은 호출자가 쿠키에도 심음.
        """
        link = self._require_active_link(token)
        self.repository.append_access_step(link.link_id, AccessStep.LOGIN_CLICKED, None, self.clock.now())
        nonce = generate_nonce()
        return LoginStartResult(self.login_urls.build_authorize_url(build_login_state(token, nonce)), nonce)

    def record_login_event(self, token: str, request: LoginEventRequest) -> None:
        """로그인 실패·취소·전화번호 로그인 버튼 누름 횟수를 단계 줄로 쌓음."""
        link = self._require_active_link(token)
        self.repository.append_access_step(link.link_id, AccessStep(request.kind.value), None, self.clock.now())

    def view_shared_record(self, member_id: str, token: str) -> LandlordRecordView:
        """로그인한 계정의 열람을 기록하고 확정 기록을 돌려줌.

        판정: 기록 주인이면 본인 미리 보기(세지 않고 묶지 않음). 묶인 계정이 없으면 이 계정에 묶음.
        같은 계정이면 열람 갱신. 다른 계정이면 시도 시각만 남기고 403임.
        방법: 화면 내용(읽기 주소 서명 포함)을 먼저 만든 뒤 묶기·열람 줄을 저장함(서명 실패 503이면 남지 않음).
        묶기는 조건부 갱신이라 동시에 두 계정이 처음 열면 1개만 묶이고 나머지는 다시 판정해 다른 계정이 됨.
        예외: LINK_UNAVAILABLE(404), LINK_BOUND_TO_OTHER_ACCOUNT(403).
        """
        link = self._require_active_link(token)
        now = self.clock.now()
        self.repository.append_access_step(link.link_id, AccessStep.LOGIN_COMPLETED, member_id, now)
        snapshot = self.reader.read_confirmed(link.record_id, ReadScope.FULL)
        if snapshot is None:
            raise link_unavailable()
        decision = decide_view(link, member_id, snapshot.ownerMemberId)
        # 사진 읽기 주소 서명이 실패(503)해도 계정 묶기·열람 줄이 남지 않도록, 저장하기 전에 화면 내용을 먼저 만듦
        view = (
            self._build_view(snapshot, "LANDLORD", member_id)
            if decision is ViewDecision.BIND or decision is ViewDecision.SAME_ACCOUNT
            else None
        )
        for _ in range(_MAX_BIND_ATTEMPTS):
            if decision is not ViewDecision.BIND:
                break
            if self.repository.bind_viewer_if_unbound(link.link_id, member_id, now):
                decision = ViewDecision.SAME_ACCOUNT
                break
            refreshed = self.repository.find_link_by_token(token)
            if refreshed is None:
                raise link_unavailable()
            link = refreshed
            decision = decide_view(link, member_id, snapshot.ownerMemberId)
        if decision is ViewDecision.UNAVAILABLE:
            raise link_unavailable()
        if decision is ViewDecision.OWNER_PREVIEW:
            return self._build_view(snapshot, "OWNER_PREVIEW", member_id)
        if decision is ViewDecision.OTHER_ACCOUNT or decision is ViewDecision.BIND:
            self.repository.append_access_step(link.link_id, AccessStep.OTHER_ACCOUNT_ATTEMPT, member_id, now)
            raise DeliveryError(
                ErrorCode.LINK_BOUND_TO_OTHER_ACCOUNT, "이 링크는 다른 계정에서 이미 열었어요. 보낸 분께 알려 주세요"
            )
        self.repository.upsert_view(link.link_id, member_id, now)
        return view if view is not None else self._build_view(snapshot, "LANDLORD", member_id)

    def get_owner_preview(self, member_id: str, record_id: str) -> LandlordRecordView:
        """기록 주인에게 임대인 화면과 같은 내용을 보여 줌(열람으로 세지 않고 링크를 묶지 않음).

        검사 순서: 기록 주인(403, 기록 유무도 알리지 않음) → 확정 여부(409).
        """
        owner = self.reader.read_owner(record_id) if is_uuid(record_id) else None
        if owner is None or owner.ownerMemberId != member_id:
            raise DeliveryError(ErrorCode.FORBIDDEN_NOT_OWNER, "내 기록만 볼 수 있어요")
        snapshot = self.reader.read_confirmed(record_id, ReadScope.FULL) if owner.moveInConfirmed else None
        if snapshot is None:
            raise DeliveryError(ErrorCode.RECORD_NOT_CONFIRMED, "입주 기록을 확정한 뒤 보낼 수 있어요")
        return self._build_view(snapshot, "OWNER_PREVIEW", member_id)

    def _require_active_link(self, token: str) -> ShareLink:
        """사용 중 링크를 찾음. 형식이 틀렸거나 없거나 폐기됐으면 같은 404로 거절함."""
        link = self.repository.find_link_by_token(token) if is_valid_link_token(token) else None
        if link is None or not link.is_active:
            raise link_unavailable()
        return link

    def _build_view(self, snapshot: ConfirmedRecordSnapshot, mode: str, member_id: str) -> LandlordRecordView:
        landlord_mode = mode == "LANDLORD"
        responses = self.repository.find_responses(snapshot.recordId, member_id) if landlord_mode else []
        return LandlordRecordView(
            mode="LANDLORD" if landlord_mode else "OWNER_PREVIEW",
            respondEnabled=landlord_mode,
            address=f"{snapshot.address} {snapshot.addressDetail}".strip(),
            moveInDate=snapshot.moveInDate,
            moveInConfirmedAt=snapshot.moveInConfirmedAt,
            firstRecord=[self._space_view(space) for space in snapshot.spaces],
            additions=[
                LandlordAdditionView(
                    additionId=addition.additionId,
                    dayLabel=f"입주 {addition.dayN}일째 추가",
                    registeredAt=addition.registeredAt,
                    spaces=[self._space_view(space) for space in addition.spaces],
                )
                for addition in snapshot.additions
            ],
            myResponses=[to_response_line(line, self.storage, self.clock, self.policy) for line in responses],
        )

    def _space_view(self, space: ConfirmedSpaceSnapshot) -> LandlordSpaceView:
        return LandlordSpaceView(
            spaceCode=space.spaceCode,
            status=space.status,
            photos=[self._photo_view(photo) for photo in space.photos],
        )

    def _photo_view(self, photo: ConfirmedPhotoSnapshot) -> LandlordPhotoView:
        thumb_key = photo.thumbnailKey or photo.originalKey
        if thumb_key is None:
            raise DeliveryError(
                ErrorCode.DEPENDENCY_UNAVAILABLE, "사진을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요"
            )
        original = (
            issue_photo_url(self.storage, self.clock, self.policy, photo.originalKey, photo.photoNo)
            if photo.originalKey
            else None
        )
        return LandlordPhotoView(
            photoNo=photo.photoNo,
            shotType=photo.shotType,
            receivedAt=photo.receivedAt,
            label=photo.label,
            text=photo.text,
            thumbnail=issue_photo_url(self.storage, self.clock, self.policy, thumb_key, photo.photoNo),
            original=original,
        )
