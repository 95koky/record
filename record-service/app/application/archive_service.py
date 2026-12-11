"""기록 모아 보기와 원본 읽기 주소 발급 흐름."""

from datetime import datetime

from ..domain import progress_rules
from ..domain.models import Photo, Record, RecordPhase, SpaceCode, SpaceState
from .access import PhotoViewBuilder, load_owned_record
from .models import ErrorCode, MyRecordsResponse, PhotoReadUrl, RecordError, RecordSummary
from .ports import ClockPort, RecordRepositoryPort


class ArchiveService:
    """회원 자신의 기록을 공간별로 묶어 보여 주고 원본 읽기 주소를 발급함. 읽기 전용."""

    def __init__(self, records: RecordRepositoryPort, views: PhotoViewBuilder, clock: ClockPort):
        self.records, self.views, self.clock = records, views, clock

    def get_my_records(self, member_id: str) -> MyRecordsResponse:
        """로그인한 회원의 기록을 공간별로 묶어 돌려줌. 덧붙이기 가능 여부는 볼 때 계산함."""
        now = self.clock.now()
        summaries = [self._summary(record, now) for record in self.records.find_records_by_owner(member_id)]
        return MyRecordsResponse(records=summaries)

    def issue_original_read_url(self, member_id: str, photo_no: str) -> PhotoReadUrl:
        """원본 사진의 짧은 기한 읽기 주소를 발급함. 예외: 404 사진 없음(지운 사진 포함), 403 주인 아님."""
        photo = self.records.find_photo(photo_no)
        if photo is None:
            raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
        load_owned_record(self.records, photo.record_id, member_id)
        if photo.deleted:  # 지운 사진은 없는 사진처럼 다룸(주인에게도 원본 주소를 내주지 않음)
            raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
        return self.views.read_url(photo.original_key, photo.photo_no)

    def _summary(self, record: Record, now: datetime) -> RecordSummary:
        """기록 1건의 모아 보기 요약. 입주·퇴거·추가 사진을 공간별로 한 칸에 모아 시점 값을 함께 줌."""
        attempts = self.records.find_photos(record.record_id)
        entries = self.records.find_space_entries(record.record_id)
        merged: list[SpaceState] = []
        for space_code in SpaceCode:
            photos: list[Photo] = []
            status = None
            required = False
            for phase in (RecordPhase.MOVE_IN, RecordPhase.MOVE_OUT, RecordPhase.ADDITION):
                state = next(
                    s for s in progress_rules.build_space_states(entries, attempts, phase) if s.space_code is space_code
                )
                required = state.required
                visible = [p for p in state.photos if phase is not RecordPhase.ADDITION or p.locked]
                photos.extend(visible)
                status = state.status or status
            photos.sort(key=lambda p: p.received_at)
            if photos or status is not None or required:
                merged.append(
                    SpaceState(space_code, required, status, bool(photos) or status is not None, tuple(photos))
                )
        return RecordSummary(
            record_id=record.record_id,
            address=record.address,
            address_detail=record.address_detail,
            move_in_date=record.move_in_date,
            move_out_date=record.move_out_date,
            move_in_confirmed_at=record.move_in_confirmed_at,
            move_out_confirmed_at=record.move_out_confirmed_at,
            addition_open=progress_rules.is_addition_open(record.move_in_date, now)
            and record.move_in_confirmed_at is not None,
            addition_deadline=progress_rules.addition_deadline(record.move_in_date),
            spaces=[self.views.space_progress(state) for state in merged],
        )
