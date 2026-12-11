"""진행판·최종확인 조회 흐름."""

from ..domain import capture_rules, confirm_rules, progress_rules
from ..domain.models import RecordPhase, SpaceStatus
from .access import PhotoViewBuilder, load_owned_record
from .models import FinalCheckResponse, ProgressBoardResponse
from .ports import ClockPort, RecordRepositoryPort


class ProgressService:
    """공간별 채움 상태와 확정 직전 확인 내용을 돌려줌. 지문값 불일치·지운 사진은 빼고 셈."""

    def __init__(self, records: RecordRepositoryPort, views: PhotoViewBuilder, clock: ClockPort):
        self.records, self.views, self.clock = records, views, clock

    def get_progress_board(self, member_id: str, record_id: str, phase: str) -> ProgressBoardResponse:
        """진행판. 다시 로그인했을 때 초안을 불러오는 데도 씀. 예외: 404 없음, 403 주인 아님."""
        record = load_owned_record(self.records, record_id, member_id)
        phase_value = RecordPhase(phase)
        attempts = [p for p in self.records.find_photos(record_id) if p.phase is phase_value]
        states = progress_rules.build_space_states(self.records.find_space_entries(record_id), attempts, phase_value)
        can_confirm = not record.is_locked(phase_value) and confirm_rules.check_confirm(states, attempts, set()).ok
        required_total = len(capture_rules.REQUIRED_SPACES)
        missing = progress_rules.missing_required(states)
        return ProgressBoardResponse(
            record_id=record_id,
            phase=phase,  # type: ignore[arg-type]  # 라우터가 MOVE_IN·MOVE_OUT만 넘김
            required_filled_count=progress_rules.required_filled_count(states),
            required_total=required_total,
            missing_required=missing,
            can_confirm=can_confirm,
            move_in_day_n=progress_rules.move_in_day_n(record.move_in_date, self.clock.now().date()),
            spaces=[self.views.space_progress(state) for state in states],
        )

    def get_final_check(self, member_id: str, record_id: str) -> FinalCheckResponse:
        """입주 확정 직전 화면용 요약. 덧붙이기 마지막 날은 저장하지 않고 서비스 시계로 계산함."""
        record = load_owned_record(self.records, record_id, member_id)
        attempts = [p for p in self.records.find_photos(record_id) if p.phase is RecordPhase.MOVE_IN]
        entries = self.records.find_space_entries(record_id)
        states = progress_rules.build_space_states(entries, attempts, RecordPhase.MOVE_IN)
        missing = progress_rules.missing_required(states)
        not_applicable = [s.space_code for s in states if s.status is SpaceStatus.NOT_APPLICABLE]
        can_confirm = (
            not record.is_locked(RecordPhase.MOVE_IN) and confirm_rules.check_confirm(states, attempts, set()).ok
        )
        return FinalCheckResponse(
            record_id=record_id,
            required_filled_count=progress_rules.required_filled_count(states),
            missing_required=missing,
            photo_count=sum(len(s.photos) for s in states),
            defect_count=progress_rules.defect_count(states),
            not_applicable_spaces=not_applicable,
            addition_deadline=progress_rules.addition_deadline(record.move_in_date),
            addition_available_after_confirm=progress_rules.is_addition_open(record.move_in_date, self.clock.now()),
            can_confirm=can_confirm,
        )
