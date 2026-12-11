"""전달확인 서비스 요청·응답·오류 모델(DTO)과 공통 규약."""

from dataclasses import dataclass
from datetime import date, datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field

from ..domain.models import (
    DefectLabel,
    DeliveryChannel,
    DraftKind,
    LandlordStage,
    LoginEventKind,
    ResponseKind,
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


class DeliveryError(Exception):
    """계층 공통 오류. 오류 코드·메시지·HTTP 상태를 함께 담음."""

    def __init__(
        self,
        code: ErrorCode,
        message: str,
        status_code: int | None = None,
        field_errors: list[FieldError] | None = None,
    ):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code if status_code is not None else ERROR_STATUS[code]
        self.field_errors = field_errors or []


class ApiConfig(BaseModel):
    """API 진입점 설정. bootstrap이 환경변수에서 읽어 presentation에 전달함."""

    cors_allowed_origins: list[str] = Field(default_factory=list)  # 허용 Origin 목록, 비어 있으면 CORS 미허용
    log_level: str = "INFO"


@dataclass(frozen=True)
class ServicePolicy:
    """서비스 정책 값. 환경변수에서 읽어 bootstrap이 주입함."""

    read_url_ttl_seconds: int
    link_base_url: str
    idempotency_retention_hours: int


@dataclass(frozen=True)
class IdempotencyScope:
    """같은 요청 키의 범위(회원 번호, operationId, 키)."""

    member_id: str
    operation_id: str
    idem_key: str


@dataclass(frozen=True)
class IdempotentResult:
    """같은 요청 키의 첫 결과. 요청 지문이 같으면 재전송, 다르면 거절함."""

    request_digest: str
    result: dict[str, object]


@dataclass(frozen=True)
class LoginStartResult:
    """로그인 시작 결과. nonce는 쿠키에 심을 1회용 값임."""

    authorize_url: str
    nonce: str


@dataclass(frozen=True)
class StoredObjectionPhoto:
    """이의 사진 저장 결과."""

    photo_key: str


class ReadScope(str, Enum):
    """기록 읽기 범위. SUMMARY는 사진 키 없이, FULL은 사진 키를 포함함."""

    SUMMARY = "SUMMARY"
    FULL = "FULL"


# ---------- 기록 읽기 결과(Snapshot). 기록 서비스 내부 계약의 JSON 모양과 같은 이름을 씀 ----------


class ConfirmedPhotoSnapshot(BaseModel):
    """확정 기록의 사진 한 장."""

    photoNo: str
    shotType: ShotType
    receivedAt: datetime
    label: DefectLabel | None = None
    text: str | None = None
    thumbnailKey: str | None = None
    originalKey: str | None = None


class ConfirmedSpaceSnapshot(BaseModel):
    """확정 기록의 공간 한 곳."""

    spaceCode: SpaceCode
    status: SpaceStatus
    photos: list[ConfirmedPhotoSnapshot] = Field(default_factory=list)


class ConfirmedAdditionSnapshot(BaseModel):
    """입주 뒤 덧붙인 기록 1건."""

    additionId: str
    dayN: int
    registeredAt: datetime
    spaces: list[ConfirmedSpaceSnapshot] = Field(default_factory=list)


class ConfirmedRecordSnapshot(BaseModel):
    """확정 기록 전체. 전달확인 서비스는 읽기만 하고 저장하지 않음."""

    recordId: str
    ownerMemberId: str
    address: str
    addressDetail: str
    moveInDate: date
    moveInConfirmedAt: datetime
    spaces: list[ConfirmedSpaceSnapshot] = Field(default_factory=list)
    additions: list[ConfirmedAdditionSnapshot] = Field(default_factory=list)


class RecordOwnerSnapshot(BaseModel):
    """기록 주인 계정과 입주 확정 여부."""

    recordId: str
    ownerMemberId: str
    moveInConfirmed: bool


# ---------- API 요청·응답 DTO(yaml 스키마 이름 그대로) ----------


class PhotoReadUrl(BaseModel):
    """짧은 기한 읽기 주소."""

    photoNo: str | None = None
    url: str
    expiresAt: datetime


class ShareLinkRequest(BaseModel):
    """공유 링크 가져오기 요청."""

    draftKind: DraftKind


class MessageDraft(BaseModel):
    """메시지 초안."""

    text: str
    defectCount: int
    omittedDefectCount: int


class ShareLinkResponse(BaseModel):
    """링크와 메시지 초안."""

    linkUrl: str
    linkCreatedAt: datetime
    messageDraft: MessageDraft


class DeliveryRequest(BaseModel):
    """보냈다고 남기기 요청."""

    channel: DeliveryChannel
    round: DraftKind


class DeliveryResponse(BaseModel):
    """보냄 기록 결과."""

    deliveryId: str
    channel: DeliveryChannel
    round: DraftKind
    sentAt: datetime
    replayed: bool


class UnbindResponse(BaseModel):
    """열람 계정 풀기 결과."""

    linkUrl: str
    unboundAt: datetime


class ResponseTarget(BaseModel):
    """응답 대상."""

    scope: Literal["ALL", "ITEM"]
    section: Literal["FIRST", "ADDITION"] | None = None
    spaceCode: SpaceCode | None = None
    photoNo: str | None = None
    additionId: str | None = None


class LandlordResponseLine(BaseModel):
    """임대인 응답 한 줄."""

    responseId: str
    kind: ResponseKind
    target: ResponseTarget
    text: str | None = None
    photoKeys: list[str] = Field(default_factory=list)
    photos: list[PhotoReadUrl] = Field(default_factory=list)
    respondedAt: datetime
    replayed: bool | None = None


class LandlordStatusResponse(BaseModel):
    """임대인 상태 카드 내용."""

    recordId: str
    stage: LandlordStage
    stageDayN: int | None = None
    statusText: str | None = None  # yaml은 선택 칸. 서버는 항상 채워 보냄
    lastSentAt: datetime | None = None
    firstViewedAt: datetime | None = None
    lastViewedAt: datetime | None = None
    viewCount: int
    responses: list[LandlordResponseLine]
    otherAccountAttempts: list[datetime]
    canFixLink: bool


class LinkLandingResponse(BaseModel):
    """로그인 전 첫 화면 6줄."""

    senderLabel: str
    maskedAddress: str
    meaningNotice: str
    bindingNotice: str
    landlordNotice: str
    loginGuide: str


class LoginStartResponse(BaseModel):
    """카카오 이동 주소."""

    authorizeUrl: str


class LoginEventRequest(BaseModel):
    """로그인 실패·취소 사건."""

    kind: LoginEventKind


class LandlordPhotoView(BaseModel):
    """임대인 화면용 사진. 늦게 올라감 표시·촬영 시각·지문 대조 결과는 넣지 않음."""

    photoNo: str
    shotType: ShotType
    receivedAt: datetime
    label: DefectLabel | None = None
    text: str | None = None
    thumbnail: PhotoReadUrl
    original: PhotoReadUrl | None = None


class LandlordSpaceView(BaseModel):
    """임대인 화면의 공간 한 곳."""

    spaceCode: SpaceCode
    status: SpaceStatus
    photos: list[LandlordPhotoView]


class LandlordAdditionView(BaseModel):
    """임대인 화면의 추가 기록 1건."""

    additionId: str
    dayLabel: str
    registeredAt: datetime
    spaces: list[LandlordSpaceView]


class LandlordRecordView(BaseModel):
    """임대인 열람·본인 미리 보기 내용."""

    mode: Literal["LANDLORD", "OWNER_PREVIEW"]
    respondEnabled: bool
    address: str
    moveInDate: date
    moveInConfirmedAt: datetime
    firstRecord: list[LandlordSpaceView]
    additions: list[LandlordAdditionView]
    myResponses: list[LandlordResponseLine]


class ObjectionPhotoUploadResponse(BaseModel):
    """이의 사진 올리기 결과."""

    photoKey: str
    uploadedAt: datetime


class LandlordResponseRequest(BaseModel):
    """확인·이의 남기기 요청."""

    target: ResponseTarget
    kind: ResponseKind
    text: str | None = Field(default=None, max_length=300)
    photoKeys: list[str] = Field(default_factory=list)
