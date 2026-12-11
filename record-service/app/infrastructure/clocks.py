"""서비스 시계 구현. 업무 시각은 모두 이 시계에서만 얻음(DB now() 사용 금지)."""

from datetime import datetime

from ..application.ports import ClockPort
from ..domain.models import KST


class KstClock(ClockPort):
    """실제 현재 시각을 한국 시간으로 돌려주는 시계."""

    def now(self) -> datetime:
        """현재 시각(한국 시간, 시간대 포함)."""
        return datetime.now(KST)


class FixedClock(ClockPort):
    """시험 전용 고정 시계. 운영 설정에서 켜져 있으면 bootstrap이 시작을 거절함."""

    def __init__(self, fixed: datetime):
        self.fixed = fixed.astimezone(KST) if fixed.tzinfo else fixed.replace(tzinfo=KST)

    def now(self) -> datetime:
        """고정된 시각을 돌려줌."""
        return self.fixed
