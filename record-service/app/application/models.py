"""기록 서비스 요청·응답·오류 모델(DTO)과 공통 규약."""

from dataclasses import dataclass
from datetime import date, datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool
from pydantic.alias_generators import to_camel

from ..domain.models import (
    DefectLabel,
    HashMatch,
    NextScreen,
    RecordPhase,
    ShotType,
    SpaceCode,
    SpaceStatus,
)


class ErrorCode(str, Enum):
    """API 공통 오류 코드 27개. HTTP 상태는 ERROR_STATUS가 정함(계약 파일 우선, 계획서 D-08)."""

    VALIDATION_FAILED = "VALIDATION_FAILED"
    IDEMPOTENCY_KEY_REQUIRED = "IDEMPOTENCY_KEY_REQUIRED"
    CONSENT_REQUIRED = "CONSENT_REQUIRED"
    UNDER_AGE_14 = "UNDER_AGE_14"
    UNAUTHENTICATED = "UNAUTHENTICATED"
    KAKAO_AUTH_FAILED = "KAKAO_AUTH_FAILED"
    FORBIDDEN_NOT_OWNER = "FORBIDDEN_NOT_OWNER"
    LINK_BOUND_TO_OTHER_ACCOUNT = "LINK_BOUND_TO_OTHER_ACCOUNT"
    NOT_BOUND_ACCOUNT = "NOT_BOUND_ACCOUNT"
    OWNER_PREVIEW_ONLY = "OWNER_PREVIEW_ONLY"
    RESOURCE_NOT_FOUND = "RESOURCE_NOT_FOUND"
    LINK_UNAVAILABLE = "LINK_UNAVAILABLE"
    RECORD_LOCKED = "RECORD_LOCKED"
    SPACE_PHOTO_LIMIT_EXCEEDED = "SPACE_PHOTO_LIMIT_EXCEEDED"
    RECORD_NOT_CONFIRMED = "RECORD_NOT_CONFIRMED"
    MOVE_OUT_NOT_CONFIRMED = "MOVE_OUT_NOT_CONFIRMED"
    LANDLORD_ALREADY_RESPONDED = "LANDLORD_ALREADY_RESPONDED"
    UNSUPPORTED_FILE_TYPE = "UNSUPPORTED_FILE_TYPE"
    IDEMPOTENCY_KEY_REUSED = "IDEMPOTENCY_KEY_REUSED"
    PHOTO_HAS_LOCATION = "PHOTO_HAS_LOCATION"
    SPACE_STATUS_NOT_ALLOWED = "SPACE_STATUS_NOT_ALLOWED"
    CONFIRM_REQUIREMENTS_UNMET = "CONFIRM_REQUIREMENTS_UNMET"
    ADDITION_PERIOD_ENDED = "ADDITION_PERIOD_ENDED"
    INTERNAL_ERROR = "INTERNAL_ERROR"
    IDP_UNAVAILABLE = "IDP_UNAVAILABLE"
    PHOTO_STORE_FAILED = "PHOTO_STORE_FAILED"
    DEPENDENCY_UNAVAILABLE = "DEPENDENCY_UNAVAILABLE"


# 오류 코드별 HTTP 상태. RECORD_NOT_CONFIRMED는 공개 창구에서 409, 내부 계약에서만 404로 다룸.
ERROR_STATUS: dict[ErrorCode, int] = {
    ErrorCode.VALIDATION_FAILED: 400,
    ErrorCode.IDEMPOTENCY_KEY_REQUIRED: 400,
    ErrorCode.CONSENT_REQUIRED: 400,
    ErrorCode.UNDER_AGE_14: 400,
    ErrorCode.UNAUTHENTICATED: 401,
    ErrorCode.KAKAO_AUTH_FAILED: 401,
    ErrorCode.FORBIDDEN_NOT_OWNER: 403,
    ErrorCode.LINK_BOUND_TO_OTHER_ACCOUNT: 403,
    ErrorCode.NOT_BOUND_ACCOUNT: 403,
    ErrorCode.OWNER_PREVIEW_ONLY: 403,
    ErrorCode.RESOURCE_NOT_FOUND: 404,
    ErrorCode.LINK_UNAVAILABLE: 404,
    ErrorCode.RECORD_LOCKED: 409,
    ErrorCode.SPACE_PHOTO_LIMIT_EXCEEDED: 409,
    ErrorCode.RECORD_NOT_CONFIRMED: 409,
    ErrorCode.MOVE_OUT_NOT_CONFIRMED: 409,
    ErrorCode.LANDLORD_ALREADY_RESPONDED: 409,
    ErrorCode.UNSUPPORTED_FILE_TYPE: 415,
    ErrorCode.IDEMPOTENCY_KEY_REUSED: 422,
    ErrorCode.PHOTO_HAS_LOCATION: 422,
    ErrorCode.SPACE_STATUS_NOT_ALLOWED: 422,
    ErrorCode.CONFIRM_REQUIREMENTS_UNMET: 422,
    ErrorCode.ADDITION_PERIOD_ENDED: 422,
    ErrorCode.INTERNAL_ERROR: 500,
    ErrorCode.IDP_UNAVAILABLE: 503,
    ErrorCode.PHOTO_STORE_FAILED: 503,
    ErrorCode.DEPENDENCY_UNAVAILABLE: 503,
}


class FieldError(BaseModel):
    """입력 칸 하나의 검사 실패 내용."""

    field: str
    reason: str


class ErrorResponse(BaseModel):
    """모든 오류 응답의 공통 모양."""

    code: ErrorCode
    message: str
    fieldErrors: list[FieldError] = Field(default_factory=list)  # noqa: N815 - 계약 이름 그대로
    details: dict[str, object] | None = None
    traceId: str  # noqa: N815 - 계약 이름 그대로(yaml required, 오류 본문을 만드는 곳이 항상 채움)


class RecordError(Exception):
    """계층 공통 오류. 오류 코드·메시지·HTTP 상태와 칸별 오류·추가 정보·추적 번호를 담음."""

    def __init__(
        self,
        code: ErrorCode,
        message: str,
        status_code: int | None = None,
        field_errors: list[FieldError] | None = None,
        details: dict[str, object] | None = None,
        trace_id: str | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code if status_code is not None else ERROR_STATUS[code]
        self.field_errors = field_errors or []
        self.details = details
        self.trace_id = trace_id


class ApiConfig(BaseModel):
    """API 진입점 설정. bootstrap이 환경변수에서 읽어 presentation에 전달함."""

    cors_allowed_origins: list[str] = Field(default_factory=list)  # 허용 Origin 목록, 비어 있으면 CORS 미허용
    log_level: str = "INFO"


# ---------- 서비스 내부 값 ----------


@dataclass(frozen=True)
class ServicePolicy:
    """서비스 업무 설정. bootstrap이 환경변수에서 읽어 주입함."""

    read_url_ttl_seconds: int
    late_upload_threshold_minutes: int
    idempotency_retention_hours: int


@dataclass(frozen=True)
class IdempotencyScope:
    """같은 요청 키의 범위(회원 번호, operationId, 키)."""

    member_id: str
    operation_id: str
    key: str


@dataclass(frozen=True)
class StoredResult:
    """저장된 같은 요청 키 결과. 요청 본문 지문(request_digest)으로 같은 본문인지 대조함."""

    request_digest: str
    result: dict[str, object]


@dataclass(frozen=True)
class IssuedToken:
    """발급한 로그인 정보."""

    token: str
    expires_in: int


@dataclass(frozen=True)
class StoredPhotoKeys:
    """사진 저장소에 저장한 원본·작은 사본의 키."""

    original_key: str
    thumbnail_key: str


@dataclass(frozen=True)
class ImageInfo:
    """사진 파일 검사 결과. media_type이 None이면 지원하지 않는 파일임."""

    media_type: str | None
    has_location: bool


@dataclass(frozen=True)
class LandlordCallbackResult:
    """임대인 웹 로그인 돌아오기 결과. session_token이 없으면 실패·취소임."""

    redirect_path: str
    session_token: str | None
    max_age_seconds: int


# ---------- 요청·응답 DTO(yaml 스키마 이름 그대로, 속성은 camelCase) ----------


class CamelModel(BaseModel):
    """yaml의 camelCase 속성명과 Python snake_case 필드를 연결하는 공통 기반 모델."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class PhotoReadUrl(CamelModel):
    """짧은 기한 읽기 주소(Valet Key)."""

    photo_no: str | None = None
    url: str
    expires_at: datetime


class ConsentInfo(CamelModel):
    """수집 동의와 만 14세 이상 확인."""

    privacy_agreed: StrictBool
    over14_confirmed: StrictBool
    policy_version: str = Field(max_length=20)


class TenantLoginRequest(CamelModel):
    """임차인 앱 카카오 로그인 요청."""

    authorization_code: str = Field(min_length=1, max_length=512)
    redirect_uri: str = Field(max_length=300)
    consent: ConsentInfo


class TenantLoginResponse(CamelModel):
    """임차인 앱 카카오 로그인 응답."""

    access_token: str
    token_type: Literal["Bearer"]
    expires_in: int
    member_id: str
    next_screen: NextScreen
    draft_record_id: str | None = None


class HouseInfoRequest(CamelModel):
    """입주 정보 저장 요청."""

    address: str = Field(min_length=1, max_length=200)
    address_detail: str = Field(max_length=50)  # 빈 값 허용: 단독주택 등 동·호수가 없는 집(yaml에 minLength 없음)
    move_in_date: date
    move_out_date: date | None = None


class HouseInfoResponse(CamelModel):
    """입주 정보 저장 응답."""

    record_id: str
    move_out_alert_dates: list[date]


class MoveOutDateRequest(CamelModel):
    """퇴거 예정일 바꾸기 요청."""

    move_out_date: date


class MoveOutDateResponse(CamelModel):
    """퇴거 예정일 바꾸기 응답."""

    record_id: str
    move_out_date: date
    move_out_alert_dates: list[date]


class SpaceStatusRequest(CamelModel):
    """공간 상태 정하기 요청."""

    phase: Literal["MOVE_IN", "MOVE_OUT"]
    status: SpaceStatus


class SpaceStatusResponse(CamelModel):
    """공간 상태 정하기 응답."""

    record_id: str
    space_code: SpaceCode
    phase: Literal["MOVE_IN", "MOVE_OUT"]
    status: SpaceStatus
    filled: bool


class PhotoUploadResponse(CamelModel):
    """사진 올리기 응답."""

    photo_no: str
    received_at: datetime
    hash_match: HashMatch
    counted_as_filled: bool
    duplicate: bool


class DefectDetailRequest(CamelModel):
    """상세 기록 저장 요청."""

    label: DefectLabel | None = None
    text: str | None = Field(default=None, max_length=100)


class DefectDetailResponse(CamelModel):
    """상세 기록 저장 응답."""

    photo_no: str
    label: DefectLabel | None = None
    text: str | None = None
    saved_at: datetime


class TenantPhotoView(CamelModel):
    """임차인 화면용 사진 정보(늦게 올라감 표시 포함. 임대인 쪽으로는 넘기지 않음)."""

    photo_no: str
    phase: RecordPhase
    shot_type: ShotType
    received_at: datetime
    captured_at: datetime | None = None
    hash_match: HashMatch
    late_upload: bool
    label: DefectLabel | None = None
    text: str | None = None
    thumbnail: PhotoReadUrl


class SpaceProgress(CamelModel):
    """공간 하나의 진행 상태."""

    space_code: SpaceCode
    required: bool
    status: SpaceStatus | None = None
    filled: bool
    photo_count: int
    photos: list[TenantPhotoView]


class ProgressBoardResponse(CamelModel):
    """진행판 응답."""

    record_id: str
    phase: Literal["MOVE_IN", "MOVE_OUT"]
    required_filled_count: int
    required_total: int
    missing_required: list[SpaceCode]
    can_confirm: bool
    move_in_day_n: int | None = None
    spaces: list[SpaceProgress]


class FinalCheckResponse(CamelModel):
    """최종확인 응답."""

    record_id: str
    required_filled_count: int
    missing_required: list[SpaceCode]
    photo_count: int
    defect_count: int
    not_applicable_spaces: list[SpaceCode]
    addition_deadline: datetime
    addition_available_after_confirm: bool
    can_confirm: bool


class ConfirmRecordRequest(CamelModel):
    """기록 확정 요청."""

    phase: Literal["MOVE_IN", "MOVE_OUT"]


class ConfirmRecordResponse(CamelModel):
    """기록 확정 응답."""

    record_id: str
    phase: Literal["MOVE_IN", "MOVE_OUT"]
    confirmed_at: datetime
    first_confirmation: bool
    locked_photo_count: int
    replayed: bool


class AdditionRequest(CamelModel):
    """추가 기록 등록 요청."""

    photo_nos: list[str] = Field(min_length=1)
    label: DefectLabel | None = None
    text: str | None = Field(default=None, max_length=100)
    late_reason: str | None = Field(default=None, max_length=100)


class AdditionResponse(CamelModel):
    """추가 기록 등록 응답."""

    addition_id: str
    record_id: str
    day_n: int
    registered_at: datetime
    locked_photo_nos: list[str]
    replayed: bool


class RecordSummary(CamelModel):
    """모아 보기의 기록 1건."""

    record_id: str
    address: str
    address_detail: str
    move_in_date: date
    move_out_date: date | None = None
    move_in_confirmed_at: datetime | None = None
    move_out_confirmed_at: datetime | None = None
    addition_open: bool | None = None  # yaml은 선택 칸. 서버는 항상 채워 보냄
    addition_deadline: datetime | None = None
    spaces: list[SpaceProgress]


class MyRecordsResponse(CamelModel):
    """내 기록 모아 보기 응답."""

    records: list[RecordSummary]


class ComparisonPairView(CamelModel):
    """입주·퇴거 짝 1개."""

    space_code: SpaceCode
    shot_type: ShotType
    move_in: TenantPhotoView | None = None
    move_out: TenantPhotoView | None = None
    no_move_in_record: bool = False


class ComparisonResponse(CamelModel):
    """입주·퇴거 나란히 비교 응답."""

    record_id: str
    pairs: list[ComparisonPairView]
    additions: list[TenantPhotoView]


class HealthChecks(CamelModel):
    """상태 확인 항목."""

    database: Literal["UP", "DOWN"]
    photo_store: Literal["UP", "DOWN"]


class HealthResponse(CamelModel):
    """상태 확인 응답."""

    status: Literal["UP", "DOWN"]
    checks: HealthChecks
    checked_at: datetime


# ---------- 내부 계약(기록 읽기 포트) ----------


class ConfirmedPhotoView(CamelModel):
    """확정 기록의 사진 1장(전달확인용). 늦게 올라감·촬영 시각은 없음."""

    photo_no: str
    shot_type: ShotType
    received_at: datetime
    label: DefectLabel | None = None
    text: str | None = None
    thumbnail_key: str | None = None
    original_key: str | None = None


class ConfirmedSpaceView(CamelModel):
    """확정 기록의 공간 1칸(전달확인용)."""

    space_code: SpaceCode
    status: SpaceStatus
    photos: list[ConfirmedPhotoView]


class ConfirmedAdditionView(CamelModel):
    """확정 기록에 덧붙인 추가 기록 1건(전달확인용)."""

    addition_id: str
    day_n: int
    registered_at: datetime
    spaces: list[ConfirmedSpaceView]


class ConfirmedRecordView(CamelModel):
    """기록 읽기 포트가 전달확인 서비스에 넘기는 확정 기록."""

    record_id: str
    owner_member_id: str
    address: str
    address_detail: str
    move_in_date: date
    move_in_confirmed_at: datetime
    spaces: list[ConfirmedSpaceView]
    additions: list[ConfirmedAdditionView]


class RecordOwnerView(CamelModel):
    """기록 주인과 입주 확정 여부(기록 내용은 없음)."""

    record_id: str
    owner_member_id: str
    move_in_confirmed: bool
