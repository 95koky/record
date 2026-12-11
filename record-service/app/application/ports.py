"""기록 서비스 포트(Protocol + @abstractmethod). 포트는 쓰는 쪽(application)이 소유하고 infrastructure가 구현함."""

from abc import abstractmethod
from datetime import date, datetime
from typing import Protocol

from ..domain.models import (
    Addition,
    Confirmation,
    DefectLabel,
    Member,
    Photo,
    Record,
    RecordPhase,
    SpaceCode,
    SpaceEntry,
    SpaceStatus,
)
from .models import IdempotencyScope, ImageInfo, IssuedToken, StoredPhotoKeys, StoredResult


class IdentityProviderPort(Protocol):
    """카카오 같은 신원 제공자에서 인가 코드를 계정 구분 번호로 바꾸는 계약."""

    @abstractmethod
    def exchange_app_code(self, authorization_code: str, redirect_uri: str) -> str:
        """앱 로그인의 인가 코드를 확인하고 계정 구분 번호를 돌려줌.

        인자: authorization_code는 1회용 인가 코드, redirect_uri는 로그인 요청에 쓴 앱용 돌아올 주소.
        반환값: 신원 제공자의 계정 구분 번호(이름·전화번호는 받지 않음).
        예외: 코드가 틀렸거나 쓰였거나 기한이 지났으면 RecordError(KAKAO_AUTH_FAILED, 401),
            제공자 장애·시간 초과·설정 누락이면 RecordError(IDP_UNAVAILABLE, 503).
        부수효과: 신원 제공자로 HTTP 요청 2회(토큰 교환, 사용자 확인).
        """

    @abstractmethod
    def exchange_web_code(self, code: str) -> str:
        """임대인 웹 로그인의 인증 코드를 확인하고 계정 구분 번호를 돌려줌. 예외·부수효과는 앱 로그인과 같음."""


class MemberRepositoryPort(Protocol):
    """회원을 영속 저장소에서 찾고 만드는 계약."""

    @abstractmethod
    def find_by_kakao_account(self, kakao_account_no: str) -> Member | None:
        """계정 구분 번호로 회원 1명을 찾음. 없으면 None. 부수효과 없음."""

    @abstractmethod
    def create(self, member: Member) -> Member:
        """회원을 만듦. 동시 첫 로그인이면 먼저 저장된 회원을 돌려줌(계정 구분 번호 중복 없음).

        반환값: 저장된 회원(이미 있었다면 기존 회원).
        부수효과: 저장소에 회원 1건 기록.
        """


class RecordRepositoryPort(Protocol):
    """기록·공간·사진·확정·같은 요청 키 결과를 저장소에서 읽고 쓰는 계약.

    쓰기 메서드는 모두 한 트랜잭션이며, 사진·확정·추가 기록은 기록 행을 먼저 잠가 차례로 처리함.
    잠긴 시점을 바꾸려 하면 RecordError(RECORD_LOCKED, 409)를 발생시킴(저장소 트리거 거절도 같은 오류로 바꿈).
    """

    @abstractmethod
    def create_record(self, record: Record) -> Record:
        """기록 1건(집 정보 포함)을 저장함. 반환값은 저장된 기록."""

    @abstractmethod
    def find_record(self, record_id: str) -> Record | None:
        """기록 1건을 찾음. 없으면 None. 부수효과 없음."""

    @abstractmethod
    def find_records_by_owner(self, member_id: str) -> list[Record]:
        """회원의 기록을 만든 날 최신순으로 돌려줌. 없으면 빈 목록."""

    @abstractmethod
    def update_move_out(self, record_id: str, move_out_date: date, alert_dates: list[date]) -> Record:
        """퇴거 예정일과 알림 날짜만 바꿈(확정 뒤에도 가능). 반환값은 갱신된 기록."""

    @abstractmethod
    def find_space_entries(self, record_id: str) -> list[SpaceEntry]:
        """기록의 모든 시점 공간 상태를 돌려줌."""

    @abstractmethod
    def save_space_status(
        self, record_id: str, phase: RecordPhase, space_code: SpaceCode, status: SpaceStatus, now: datetime
    ) -> SpaceEntry:
        """공간 상태를 저장함(있으면 덮어씀).

        예외: 해당 시점이 잠겼으면 RecordError(RECORD_LOCKED, 409).
        """

    @abstractmethod
    def find_photo(self, photo_no: str) -> Photo | None:
        """사진 번호의 가장 나중 올리기 시도를 찾음. 없으면 None."""

    @abstractmethod
    def find_photos(self, record_id: str) -> list[Photo]:
        """기록의 모든 사진 시도(지운 것·불일치 포함)를 받은 시각 순으로 돌려줌."""

    @abstractmethod
    def save_photo(self, photo: Photo, max_per_space: int) -> tuple[Photo, bool]:
        """사진 정보를 저장함. 기록 행 잠금 안에서 잠금 여부와 공간당 상한을 최종 판정함.

        인자: photo.attempt_no는 무시하고 저장소가 같은 사진 번호의 다음 시도 번호를 붙임.
        반환값: (저장된 사진, 중복 여부). 같은 사진 번호가 이미 "일치"로 있으면 새로 쓰지 않고 (기존 사진, True).
        예외: RECORD_LOCKED(409), SPACE_PHOTO_LIMIT_EXCEEDED(409),
            다른 기록의 사진 번호이면 FORBIDDEN_NOT_OWNER(403).
        부수효과: 입주·퇴거 시점이면 공간 상태도 함께 저장함.
        """

    @abstractmethod
    def save_photo_detail(self, photo_no: str, label: DefectLabel | None, text: str | None, now: datetime) -> Photo:
        """사진 1장의 흠 이름표·줄글을 덮어씀. 예외: 잠겼으면 RECORD_LOCKED(409), 없으면 RESOURCE_NOT_FOUND(404)."""

    @abstractmethod
    def mark_photo_deleted(self, photo_no: str, now: datetime) -> None:
        """사진에 "지움" 표시를 함(파일은 지우지 않음). 이미 지웠으면 그대로 둠. 예외: 잠겼으면 RECORD_LOCKED(409)."""

    @abstractmethod
    def find_idempotent_result(self, scope: IdempotencyScope) -> StoredResult | None:
        """같은 요청 키의 첫 결과를 찾음. 없으면 None."""

    @abstractmethod
    def find_confirmation(self, record_id: str, phase: RecordPhase) -> Confirmation | None:
        """시점별 확정 결과를 찾음. 없으면 None."""

    @abstractmethod
    def confirm_atomically(
        self,
        record_id: str,
        phase: RecordPhase,
        scope: IdempotencyScope,
        request_digest: str,
        confirmed_at: datetime,
        required_spaces: tuple[SpaceCode, ...],
    ) -> Confirmation | None:
        """기록 행을 잠그고 필수 공간을 다시 검사한 뒤, 사진 잠금·확정 시각·확정 줄·같은 요청 키 결과를 한 번에 저장함.

        반환값: 확정 결과. 이미 확정되어 진 요청이면 None(아무것도 바꾸지 않음).
        예외: 잠금 안 재검사에서 모자라면 RecordError(CONFIRM_REQUIREMENTS_UNMET, 422, details.spacesToReupload).
        """

    @abstractmethod
    def find_additions(self, record_id: str) -> list[Addition]:
        """기록의 추가 기록을 등록한 순서대로 돌려줌."""

    @abstractmethod
    def register_addition_atomically(
        self,
        addition: Addition,
        photo_nos: list[str],
        scope: IdempotencyScope,
        request_digest: str,
    ) -> Addition | None:
        """기록 행을 잠그고 추가 기록·사진 묶기·같은 요청 키 결과를 한 번에 저장함.

        반환값: 등록된 추가 기록. 사진이 이미 다른 요청에 묶였거나 상태가 바뀌어 묶은 수가 다르면 None(변경 없음).
        """

    @abstractmethod
    def ping(self) -> bool:
        """저장소에 닿는지 가볍게 확인함. 실패하면 False(예외를 던지지 않음)."""


class PhotoStoragePort(Protocol):
    """사진 파일을 사진 저장소에 쓰고 읽기 주소를 서명하는 계약."""

    @abstractmethod
    def save_photo(self, record_id: str, photo_no: str, content: bytes, content_type: str) -> StoredPhotoKeys:
        """보존 원본과 화면용 작은 사본을 따로 저장함. 원본은 덮어쓰지 않음(저장 때마다 새 키).

        예외: 저장소 실패·설정 누락이면 RecordError(PHOTO_STORE_FAILED, 503).
        부수효과: 사진 저장소에 파일 2개 기록.
        """

    @abstractmethod
    def find_missing(self, keys: list[str]) -> list[str]:
        """저장소에 없는 키를 돌려줌. 예외: 저장소에 닿지 못하면 RecordError(PHOTO_STORE_FAILED, 503)."""

    @abstractmethod
    def issue_read_url(self, key: str, ttl_seconds: int) -> str:
        """짧은 기한 읽기 주소를 서명해 돌려줌. 예외: 서명 불가(설정 누락)이면 RecordError(PHOTO_STORE_FAILED, 503)."""

    @abstractmethod
    def ping(self) -> bool:
        """저장소 연결을 가볍게 확인함. 실패하면 False(예외를 던지지 않음)."""


class ImageInspectorPort(Protocol):
    """사진 파일의 종류와 위치값(EXIF GPS) 유무를 검사하는 계약."""

    @abstractmethod
    def inspect(self, content: bytes) -> ImageInfo:
        """파일 내용을 검사함. 지원하는 사진이 아니면 media_type이 None이고, 위치값이 있으면 has_location이 참임."""


class ClockPort(Protocol):
    """서비스 시계(한국 시간). 모든 업무 시각은 이 포트에서만 얻음."""

    @abstractmethod
    def now(self) -> datetime:
        """현재 시각(시간대 포함, 한국 시간)을 돌려줌."""


class IdGeneratorPort(Protocol):
    """식별자 생성 계약. 같은 종류의 번호는 이 포트 한 곳에서만 만듦."""

    @abstractmethod
    def new_id(self) -> str:
        """새 UUID 문자열을 돌려줌."""

    @abstractmethod
    def new_trace_id(self) -> str:
        """요청 추적 번호(10자 16진수)를 돌려줌."""


class AuthTokenPort(Protocol):
    """서비스 로그인 정보(토큰)를 발급하고 확인하는 계약."""

    @abstractmethod
    def issue(self, member_id: str) -> IssuedToken:
        """회원의 로그인 정보를 서명해 발급함."""

    @abstractmethod
    def verify(self, token: str) -> str:
        """로그인 정보를 확인하고 회원 번호를 돌려줌. 예외: 서명·만료 오류이면 RecordError(UNAUTHENTICATED, 401)."""


class AlertPort(Protocol):
    """실패 알림을 팀 메신저로 보내는 계약. 응답을 막지 않고 실패해도 흐름에 영향이 없음."""

    @abstractmethod
    def notify_failure(self, kind: str, trace_id: str, summary: str) -> None:
        """실패 알림 1건을 비동기로 보냄. 어떤 경우에도 예외를 던지지 않으며 재전송하지 않음."""
