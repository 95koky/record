"""서비스 시계 어댑터. 운영은 한국 시간 현재 시각, 시험은 고정 시각을 씀."""

from datetime import datetime

from ..application.ports import ClockPort
from ..domain.models import KST


class KstClock(ClockPort):
    """ClockPort를 실제 시스템 시각(한국 시간)으로 구현함."""

    def now(self) -> datetime:
        """한국 시간대가 붙은 현재 시각을 돌려줌."""
        return datetime.now(KST)


class FixedClock(ClockPort):
    """ClockPort를 고정 시각으로 구현함. FIXED_NOW를 켠 시험 환경에서만 씀."""

    def __init__(self, fixed: datetime):
        self.fixed = fixed if fixed.tzinfo else fixed.replace(tzinfo=KST)

    @classmethod
    def from_iso(cls, value: str) -> "FixedClock":
        """ISO 8601 문자열로 고정 시계를 만듦. 시간대가 없으면 한국 시간으로 봄."""
        return cls(datetime.fromisoformat(value))

    def now(self) -> datetime:
        """고정된 시각을 돌려줌."""
        return self.fixed.astimezone(KST)
