"""기록 서비스 도메인 모델. 저장소 기술과 무관한 업무 표현이며 표준 라이브러리만 씀."""

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from enum import Enum

KST = timezone(timedelta(hours=9))  # 서비스 시계 기준 한국 시간


class SpaceCode(str, Enum):
    """공간 이름 고정 목록. 선언 순서가 화면·비교 목록의 정렬 순서임."""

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
    """공간 상태. 해당 없음은 선택 공간과 주방만 가능함."""

    DEFECT = "DEFECT"
    NO_DEFECT = "NO_DEFECT"
    NOT_APPLICABLE = "NOT_APPLICABLE"


class ShotType(str, Enum):
    """사진 종류. 전체 또는 가까이."""

    WIDE = "WIDE"
    CLOSE = "CLOSE"


class RecordPhase(str, Enum):
    """기록 시점. 입주·7일 안 추가·퇴거."""

    MOVE_IN = "MOVE_IN"
    ADDITION = "ADDITION"
    MOVE_OUT = "MOVE_OUT"


class HashMatch(str, Enum):
    """앱 지문값과 서버 지문값의 대조 결과."""

    MATCH = "MATCH"
    MISMATCH = "MISMATCH"


class DefectLabel(str, Enum):
    """흠 이름표. 사진 1장에 1개."""

    STAIN = "STAIN"
    SCRATCH = "SCRATCH"
    MOLD = "MOLD"
    NOT_WORKING = "NOT_WORKING"
    SMELL = "SMELL"
    OTHER = "OTHER"


class NextScreen(str, Enum):
    """로그인 직후 앱이 이동할 화면."""

    HOUSE_INFO = "HOUSE_INFO"
    PROGRESS_BOARD = "PROGRESS_BOARD"
    RECORD_LIST = "RECORD_LIST"


@dataclass(frozen=True)
class Member:
    """회원. 카카오 계정 구분 번호만 가짐(이름·전화번호 없음)."""

    member_id: str
    kakao_account_no: str
    privacy_agreed_at: datetime
    policy_version: str
    created_at: datetime


@dataclass(frozen=True)
class Record:
    """기록 1건(집 정보 포함). 시점별 확정 시각이 있으면 그 시점은 잠김."""

    record_id: str
    owner_member_id: str
    address: str
    address_detail: str
    move_in_date: date
    move_out_date: date | None
    move_out_alert_dates: tuple[date, ...]
    created_at: datetime
    move_in_confirmed_at: datetime | None = None
    move_out_confirmed_at: datetime | None = None

    def confirmed_at(self, phase: RecordPhase) -> datetime | None:
        """시점별 확정 시각을 돌려줌. 추가 기록 시점은 확정 개념이 없어 None임."""
        if phase is RecordPhase.MOVE_IN:
            return self.move_in_confirmed_at
        if phase is RecordPhase.MOVE_OUT:
            return self.move_out_confirmed_at
        return None

    def is_locked(self, phase: RecordPhase) -> bool:
        """해당 시점이 확정되어 잠겼는지."""
        return self.confirmed_at(phase) is not None


@dataclass(frozen=True)
class SpaceEntry:
    """입주·퇴거 시점의 공간 상태 한 칸."""

    record_id: str
    phase: RecordPhase
    space_code: SpaceCode
    status: SpaceStatus
    updated_at: datetime


@dataclass(frozen=True)
class Photo:
    """사진 정보 1줄(올리기 시도 1회). 파일은 사진 저장소에 있고 여기에는 키·시각·지문값만 있음."""

    photo_no: str
    attempt_no: int
    record_id: str
    phase: RecordPhase
    space_code: SpaceCode
    space_status: SpaceStatus
    shot_type: ShotType
    original_key: str
    thumbnail_key: str
    received_at: datetime
    captured_at: datetime | None
    client_hash: str
    server_hash: str
    hash_match: HashMatch
    label: DefectLabel | None = None
    text: str | None = None
    detail_saved_at: datetime | None = None
    addition_id: str | None = None
    deleted: bool = False
    locked: bool = False


@dataclass(frozen=True)
class Addition:
    """입주 7일 안 추가 기록 1건. 쌓기만 함."""

    addition_id: str
    record_id: str
    day_n: int
    registered_at: datetime
    label: DefectLabel | None
    text: str | None
    late_reason: str | None


@dataclass(frozen=True)
class Confirmation:
    """시점별 확정 결과 1줄. 쌓기만 함."""

    record_id: str
    phase: RecordPhase
    confirmed_at: datetime
    first_confirmation: bool
    locked_photo_count: int
    photo_hashes: dict[str, str] = field(default_factory=dict)  # 잠근 사진 번호 → 서버 지문값


@dataclass(frozen=True)
class SpaceState:
    """한 공간의 진행 상태. 사진은 채운 것으로 세는 것(일치·안 지움)만 담음."""

    space_code: SpaceCode
    required: bool
    status: SpaceStatus | None
    filled: bool
    photos: tuple[Photo, ...]


@dataclass(frozen=True)
class ConfirmCheck:
    """확정 가능 검사 결과. 불가이면 다시 올릴 공간 목록을 가짐."""

    ok: bool
    spaces_to_reupload: tuple[SpaceCode, ...]


@dataclass(frozen=True)
class PhotoPair:
    """같은 공간·같은 사진 종류끼리 짝지은 입주·퇴거 사진. 나란히 놓기만 하며 판정은 없음."""

    space_code: SpaceCode
    shot_type: ShotType
    move_in: Photo | None
    move_out: Photo | None
