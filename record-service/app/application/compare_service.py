"""입주·퇴거 나란히 비교 흐름. 나란히 놓기만 하며 달라진 곳 표시·책임·공제 판정은 하지 않음."""

from ..domain import capture_rules
from ..domain.compare_rules import pair_photos
from ..domain.models import Photo, RecordPhase
from .access import PhotoViewBuilder, load_owned_record
from .models import ComparisonPairView, ComparisonResponse, ErrorCode, RecordError, TenantPhotoView
from .ports import RecordRepositoryPort


class CompareService:
    """확정된 입주 사진과 퇴거 사진을 같은 공간·같은 사진 종류끼리 짝지어 돌려줌."""

    def __init__(self, records: RecordRepositoryPort, views: PhotoViewBuilder):
        self.records, self.views = records, views

    def get_comparison(self, member_id: str, record_id: str) -> ComparisonResponse:
        """짝 목록과 추가 기록 사진을 돌려줌. 예외: 404 없음, 403 주인 아님, 409 MOVE_OUT_NOT_CONFIRMED."""
        record = load_owned_record(self.records, record_id, member_id)
        if record.move_out_confirmed_at is None:
            raise RecordError(ErrorCode.MOVE_OUT_NOT_CONFIRMED, "퇴거 기록을 먼저 확정해 주세요")
        locked = [
            p
            for p in capture_rules.latest_attempts(self.records.find_photos(record_id))
            if capture_rules.is_counted(p) and p.locked
        ]
        move_in = [p for p in locked if p.phase is RecordPhase.MOVE_IN]
        move_out = [p for p in locked if p.phase is RecordPhase.MOVE_OUT]
        additions = sorted((p for p in locked if p.phase is RecordPhase.ADDITION), key=lambda p: p.received_at)
        pairs = [
            ComparisonPairView(
                space_code=pair.space_code,
                shot_type=pair.shot_type,
                move_in=self._view(pair.move_in),
                move_out=self._view(pair.move_out),
                no_move_in_record=pair.move_in is None,
            )
            for pair in pair_photos(move_in, move_out)
        ]
        return ComparisonResponse(
            record_id=record_id, pairs=pairs, additions=[self.views.photo_view(p) for p in additions]
        )

    def _view(self, photo: Photo | None) -> TenantPhotoView | None:
        """사진이 있으면 화면용 정보로 바꾸고 없으면 None."""
        return self.views.photo_view(photo) if photo is not None else None
