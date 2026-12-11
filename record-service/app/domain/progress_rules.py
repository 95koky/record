"""진행 규칙: 진행 숫자, 덧붙이기 마감(8일째 0시), 입주 n일째."""

from datetime import date, datetime, timedelta

from .capture_rules import is_counted, is_filled, is_required, latest_attempts
from .models import KST, Photo, RecordPhase, ShotType, SpaceCode, SpaceEntry, SpaceState, SpaceStatus

ADDITION_DAYS = 7  # 입주 당일을 1일째로 센 덧붙이기 허용 일수. 서비스 규칙이며 법으로 정한 기한이 아님


def addition_deadline(move_in_date: date) -> datetime:
    """덧붙이기 마감 시각. 입주 당일이 1일째이고 8일째 0시(한국 시간) 전까지 가능함."""
    return datetime.combine(move_in_date + timedelta(days=ADDITION_DAYS), datetime.min.time(), tzinfo=KST)


def is_addition_open(move_in_date: date, now: datetime) -> bool:
    """지금 덧붙이기가 가능한지. 마감 시각과 같거나 지나면 닫힘."""
    return now < addition_deadline(move_in_date)


def move_in_day_n(move_in_date: date, today: date) -> int:
    """입주 n일째(입주 당일 1일째)."""
    return (today - move_in_date).days + 1


def required_filled_count(states: list[SpaceState]) -> int:
    """채워진 필수 공간 수."""
    return sum(1 for state in states if state.required and state.filled)


def defect_count(states: list[SpaceState]) -> int:
    """흠 건수. '흠 있음' 상태 공간의 가까이(CLOSE) 사진 수이며, 가까이 사진이 없는 흠 있음 공간은 1건으로 셈.

    흠 없음 공간에 남은 가까이 사진은 세지 않음(집주인 화면·메시지 초안과 같은 기준).
    """
    total = 0
    for state in states:
        if state.status is not SpaceStatus.DEFECT:
            continue
        total += max(sum(1 for photo in state.photos if photo.shot_type is ShotType.CLOSE), 1)
    return total


def missing_required(states: list[SpaceState]) -> list[SpaceCode]:
    """아직 채우지 않은 필수 공간."""
    return [state.space_code for state in states if state.required and not state.filled]


def build_space_states(entries: list[SpaceEntry], photos: list[Photo], phase: RecordPhase) -> list[SpaceState]:
    """한 시점의 공간 9칸 진행 상태를 만듦.

    인자: entries는 기록의 공간 상태, photos는 기록의 모든 사진 시도.
    방법: 채운 사진(일치·안 지움)만 공간별로 받은 시각 순으로 담고, 채움 판정은 capture_rules.is_filled를 따름.
    """
    status_by_space: dict[SpaceCode, SpaceStatus] = {e.space_code: e.status for e in entries if e.phase is phase}
    counted = [p for p in latest_attempts([p for p in photos if p.phase is phase]) if is_counted(p)]
    states: list[SpaceState] = []
    for space_code in SpaceCode:
        space_photos = tuple(sorted((p for p in counted if p.space_code is space_code), key=lambda p: p.received_at))
        status = status_by_space.get(space_code)
        states.append(
            SpaceState(space_code, is_required(space_code), status, is_filled(status, space_photos), space_photos)
        )
    return states
