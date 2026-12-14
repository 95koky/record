"""집 정보 규칙: 입주일 검사와 퇴거 알림 날짜 계산."""

import calendar
from datetime import date, timedelta

ALERT_DAYS_BEFORE = 14  # 퇴거 2주 전 알림


def is_future_date(target: date, today: date) -> bool:
    """대상 날짜가 서비스 시계 기준 오늘보다 뒤인지."""
    return target > today


MOVE_IN_LOOKBACK_YEARS = 2  # 입주일은 오늘부터 2년 전까지만 받음(2026-12-14 사용자 확정)


def earliest_move_in_date(today: date) -> date:
    """입주일로 받을 수 있는 가장 이른 날짜(오늘의 2년 전 같은 날, 경계일 포함). 2월 29일이면 2월 28일로 맞춤."""
    year = today.year - MOVE_IN_LOOKBACK_YEARS
    last_day = calendar.monthrange(year, today.month)[1]
    return date(year, today.month, min(today.day, last_day))


def is_too_old_move_in(target: date, today: date) -> bool:
    """입주일이 받을 수 있는 가장 이른 날짜보다 앞서는지."""
    return target < earliest_move_in_date(today)


def is_move_out_before_move_in(move_in_date: date, move_out_date: date | None) -> bool:
    """퇴거 예정일이 입주일보다 앞서는지(같은 날은 허용). 퇴거 예정일이 없으면 거짓."""
    return move_out_date is not None and move_out_date < move_in_date


def _one_month_before(target: date) -> date:
    """달력 기준 한 달 전 날짜. 그 달에 없는 날이면 그 달의 마지막 날로 맞춤."""
    year, month = (target.year, target.month - 1) if target.month > 1 else (target.year - 1, 12)
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(target.day, last_day))


def move_out_alert_dates(move_out_date: date | None) -> list[date]:
    """퇴거 알림 날짜(한 달 전·14일 전·당일)를 계산함. 퇴거 예정일이 없으면 빈 목록."""
    if move_out_date is None:
        return []
    return [_one_month_before(move_out_date), move_out_date - timedelta(days=ALERT_DAYS_BEFORE), move_out_date]
