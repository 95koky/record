"""집 정보 비즈니스 흐름: 입주 정보 저장, 퇴거 예정일 바꾸기."""

from datetime import date

from ..domain import house_rules
from ..domain.models import Record
from .access import load_owned_record
from .models import (
    ErrorCode,
    FieldError,
    HouseInfoRequest,
    HouseInfoResponse,
    MoveOutDateRequest,
    MoveOutDateResponse,
    RecordError,
)
from .ports import ClockPort, IdGeneratorPort, RecordRepositoryPort


class HouseService:
    """집 정보와 퇴거 알림 날짜를 다룸. 알림 예약 자체는 앱이 하며 서버는 날짜만 계산·저장함."""

    def __init__(self, records: RecordRepositoryPort, clock: ClockPort, ids: IdGeneratorPort):
        self.records, self.clock, self.ids = records, clock, ids

    def create_record(self, member_id: str, request: HouseInfoRequest) -> HouseInfoResponse:
        """집 정보와 확정 전 입주 기록(초안)을 만듦.

        예외: 입주일이 서비스 시계 기준 오늘보다 뒤이거나 오늘부터 2년 전보다 앞서면
            RecordError(VALIDATION_FAILED, 400, moveInDate 칸 안내).
            퇴거 예정일이 입주일보다 앞서면 RecordError(VALIDATION_FAILED, 400, moveOutDate 칸 안내).
        """
        now = self.clock.now()
        if house_rules.is_future_date(request.move_in_date, now.date()):
            raise RecordError(
                ErrorCode.VALIDATION_FAILED,
                "입력값을 확인해 주세요",
                field_errors=[FieldError(field="moveInDate", reason="입주일은 오늘보다 뒤일 수 없어요")],
            )
        if house_rules.is_too_old_move_in(request.move_in_date, now.date()):
            raise RecordError(
                ErrorCode.VALIDATION_FAILED,
                "입력값을 확인해 주세요",
                field_errors=[FieldError(field="moveInDate", reason="입주일은 오늘부터 2년 전까지만 적을 수 있어요")],
            )
        self._check_move_out_order(request.move_in_date, request.move_out_date)
        alert_dates = house_rules.move_out_alert_dates(request.move_out_date)
        record = self.records.create_record(
            Record(
                record_id=self.ids.new_id(),
                owner_member_id=member_id,
                address=request.address,
                address_detail=request.address_detail,
                move_in_date=request.move_in_date,
                move_out_date=request.move_out_date,
                move_out_alert_dates=tuple(alert_dates),
                created_at=now,
            )
        )
        return HouseInfoResponse(record_id=record.record_id, move_out_alert_dates=alert_dates)

    def change_move_out_date(self, member_id: str, record_id: str, request: MoveOutDateRequest) -> MoveOutDateResponse:
        """퇴거 예정일과 알림 날짜만 다시 계산해 저장함(확정 뒤에도 가능, 입주일·사진은 건드리지 않음).

        예외: 기록이 없으면 404, 주인이 아니면 403, 퇴거 예정일이 입주일보다 앞서면 400(moveOutDate 칸 안내).
        """
        record = load_owned_record(self.records, record_id, member_id)
        self._check_move_out_order(record.move_in_date, request.move_out_date)
        alert_dates = house_rules.move_out_alert_dates(request.move_out_date)
        record = self.records.update_move_out(record_id, request.move_out_date, alert_dates)
        return MoveOutDateResponse(
            record_id=record.record_id, move_out_date=request.move_out_date, move_out_alert_dates=alert_dates
        )

    @staticmethod
    def _check_move_out_order(move_in_date: date, move_out_date: date | None) -> None:
        """퇴거 예정일이 입주일보다 앞서면 moveOutDate 칸을 짚어 400으로 거절함."""
        if house_rules.is_move_out_before_move_in(move_in_date, move_out_date):
            raise RecordError(
                ErrorCode.VALIDATION_FAILED,
                "입력값을 확인해 주세요",
                field_errors=[FieldError(field="moveOutDate", reason="퇴거 예정일은 입주일보다 앞설 수 없어요")],
            )
