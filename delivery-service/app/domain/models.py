"""전달확인 서비스 도메인 모델. 열거 값과 저장소 기술에 묶이지 않는 업무 표현을 담음(표준 라이브러리만 사용)."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import Enum

# 한국 표준시. 일광절약시간이 없어 고정 오프셋으로 충분함. 날짜 경계 계산의 기준임.
KST = timezone(timedelta(hours=9))


class SpaceCode(str, Enum):
    """공간 이름 고정 목록."""

    ENTRANCE = "ENTRANCE"
    ROOM = "ROOM"
    KITCHEN = "KITCHEN"
    BATHROOM = "BATHROOM"
    WINDOW = "WINDOW"
    OTHER_ROOM = "OTHER_ROOM"
    BALCONY = "BALCONY"
    CLOSET = "CLOSET"
    APPLIANCE = "APPLIANCE"


class SpaceStatus(str, Enum):
    """공간 상태(흠 있음·없음·해당 없음)."""

    DEFECT = "DEFECT"
    NO_DEFECT = "NO_DEFECT"
    NOT_APPLICABLE = "NOT_APPLICABLE"


class ShotType(str, Enum):
    """사진 종류(전체·가까이)."""

    WIDE = "WIDE"
    CLOSE = "CLOSE"


class DefectLabel(str, Enum):
    """흠 이름표 6종."""

    STAIN = "STAIN"
    SCRATCH = "SCRATCH"
    MOLD = "MOLD"
    NOT_WORKING = "NOT_WORKING"
    SMELL = "SMELL"
    OTHER = "OTHER"


class DraftKind(str, Enum):
    """메시지 초안 종류(처음 전달·추가 기록 2번째 전달)."""

    FIRST = "FIRST"
    SECOND = "SECOND"


class DeliveryChannel(str, Enum):
    """보낸 수단."""

    KAKAOTALK = "KAKAOTALK"
    SMS = "SMS"
    OTHER = "OTHER"


class AccessStep(str, Enum):
    """링크 열기·로그인 단계 7종."""

    LINK_OPENED = "LINK_OPENED"
    LOGIN_CLICKED = "LOGIN_CLICKED"
    LOGIN_FAILED = "LOGIN_FAILED"
    LOGIN_CANCELLED = "LOGIN_CANCELLED"
    PHONE_LOGIN_CLICKED = "PHONE_LOGIN_CLICKED"
    LOGIN_COMPLETED = "LOGIN_COMPLETED"
    OTHER_ACCOUNT_ATTEMPT = "OTHER_ACCOUNT_ATTEMPT"


class LoginEventKind(str, Enum):
    """로그인 전 화면에서 보고하는 사건 3종. 단계 값으로 그대로 옮겨짐."""

    LOGIN_FAILED = "LOGIN_FAILED"
    LOGIN_CANCELLED = "LOGIN_CANCELLED"
    PHONE_LOGIN_CLICKED = "PHONE_LOGIN_CLICKED"


class ResponseKind(str, Enum):
    """응답 종류 2개. 확인은 내용 동의가 아님."""

    ACKNOWLEDGED = "ACKNOWLEDGED"
    OBJECTION = "OBJECTION"


class LandlordStage(str, Enum):
    """임대인 상태 6단계. 저장하지 않고 볼 때 계산함."""

    NOT_SENT = "NOT_SENT"
    SENT_NOT_VIEWED = "SENT_NOT_VIEWED"
    VIEWED_AWAITING = "VIEWED_AWAITING"
    VIEWED_NO_RESPONSE = "VIEWED_NO_RESPONSE"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    OBJECTED = "OBJECTED"


class ViewDecision(str, Enum):
    """링크 열람 판정 결과."""

    UNAVAILABLE = "UNAVAILABLE"
    OWNER_PREVIEW = "OWNER_PREVIEW"
    BIND = "BIND"
    SAME_ACCOUNT = "SAME_ACCOUNT"
    OTHER_ACCOUNT = "OTHER_ACCOUNT"


@dataclass(frozen=True)
class ShareLink:
    """공유 링크. 기록당 사용 중 링크는 1개이며 revoked_at이 비어 있으면 사용 중임."""

    link_id: str
    record_id: str
    token: str
    created_at: datetime
    revoked_at: datetime | None = None
    bound_member_id: str | None = None
    bound_at: datetime | None = None

    @property
    def is_active(self) -> bool:
        """폐기되지 않은 링크이면 True."""
        return self.revoked_at is None


@dataclass(frozen=True)
class DeliveryLine:
    """보냈다고 남긴 줄. 쌓기만 하며 실제 전송 여부는 확인하지 않은 임차인의 기록임."""

    delivery_id: str
    record_id: str
    link_id: str
    channel: DeliveryChannel
    round: DraftKind
    sent_at: datetime


@dataclass(frozen=True)
class ViewTotals:
    """한 기록의 열람 합계. 링크·계정이 바뀌어도 쌓인 열람을 모두 합침."""

    first_viewed_at: datetime | None
    last_viewed_at: datetime | None
    view_count: int


@dataclass(frozen=True)
class ResponseTargetValue:
    """응답 대상(전체 또는 항목 1개)."""

    scope: str
    section: str | None = None
    space_code: str | None = None
    photo_no: str | None = None
    addition_id: str | None = None


@dataclass(frozen=True)
class ResponseLine:
    """임대인 응답 한 줄. 고치기·지우기 없이 쌓기만 함."""

    response_id: str
    link_id: str
    member_id: str
    kind: ResponseKind
    target: ResponseTargetValue
    text: str | None
    photo_keys: tuple[str, ...]
    responded_at: datetime


@dataclass(frozen=True)
class DefectFact:
    """메시지 초안에 넣을 흠 한 건."""

    space_code: str
    label: str | None
    text: str | None


@dataclass(frozen=True)
class StageResult:
    """상태 계산 결과."""

    stage: LandlordStage
    stage_day_n: int | None
