"""기록 읽기 포트 뒤쪽의 읽기 전용 조회. 전달확인 서비스만 이 길로 기록에 닿음."""

from ..domain.capture_rules import is_counted, latest_attempts
from ..domain.models import Photo, RecordPhase, SpaceCode, SpaceEntry, SpaceStatus
from .models import (
    ConfirmedAdditionView,
    ConfirmedPhotoView,
    ConfirmedRecordView,
    ConfirmedSpaceView,
    ErrorCode,
    RecordError,
    RecordOwnerView,
)
from .ports import RecordRepositoryPort


class RecordQueryService:
    """확정된 기록만 전달확인용 모양으로 번역해 내놓음. 늦게 올라감 표시·휴대폰 촬영 시각·초안은 넘기지 않음."""

    def __init__(self, records: RecordRepositoryPort):
        self.records = records

    def read_confirmed_record(self, record_id: str, scope: str) -> ConfirmedRecordView:
        """확정 기록을 읽음. scope가 SUMMARY면 사진 저장 키를 비우고, FULL이면 키를 포함함.

        예외: 기록이 없거나 입주 확정 전이면 RecordError(RECORD_NOT_CONFIRMED, 404).
        """
        record = self.records.find_record(record_id)
        if record is None or record.move_in_confirmed_at is None:
            raise RecordError(ErrorCode.RECORD_NOT_CONFIRMED, "확정된 기록이 없어요", 404)
        full = scope == "FULL"
        locked = [p for p in latest_attempts(self.records.find_photos(record_id)) if is_counted(p) and p.locked]
        entries = [e for e in self.records.find_space_entries(record_id) if e.phase is RecordPhase.MOVE_IN]
        additions = []
        for addition in self.records.find_additions(record_id):
            photos = [p for p in locked if p.addition_id == addition.addition_id]
            spaces = self._spaces(photos, [], full)
            additions.append(
                ConfirmedAdditionView(
                    addition_id=addition.addition_id,
                    day_n=addition.day_n,
                    registered_at=addition.registered_at,
                    spaces=spaces,
                )
            )
        move_in_photos = [p for p in locked if p.phase is RecordPhase.MOVE_IN]
        return ConfirmedRecordView(
            record_id=record.record_id,
            owner_member_id=record.owner_member_id,
            address=record.address,
            address_detail=record.address_detail,
            move_in_date=record.move_in_date,
            move_in_confirmed_at=record.move_in_confirmed_at,
            spaces=self._spaces(move_in_photos, entries, full),
            additions=additions,
        )

    def read_record_owner(self, record_id: str) -> RecordOwnerView:
        """기록 주인 계정 번호와 입주 확정 여부만 돌려줌. 예외: 없으면 RecordError(RESOURCE_NOT_FOUND, 404)."""
        record = self.records.find_record(record_id)
        if record is None:
            raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
        return RecordOwnerView(
            record_id=record.record_id,
            owner_member_id=record.owner_member_id,
            move_in_confirmed=record.move_in_confirmed_at is not None,
        )

    @staticmethod
    def _spaces(photos: list[Photo], entries: list[SpaceEntry], full: bool) -> list[ConfirmedSpaceView]:
        """사진을 공간별로 묶음. 공간 상태 줄이 있는 공간(해당 없음 포함)은 사진이 없어도 담음."""
        status_by_space = {e.space_code: e.status for e in entries}
        views: list[ConfirmedSpaceView] = []
        for space_code in SpaceCode:
            space_photos = sorted((p for p in photos if p.space_code is space_code), key=lambda p: p.received_at)
            if not space_photos and space_code not in status_by_space:
                continue
            status = status_by_space.get(space_code) or (
                space_photos[0].space_status if space_photos else SpaceStatus.NO_DEFECT
            )
            views.append(
                ConfirmedSpaceView(
                    space_code=space_code,
                    status=status,
                    photos=[
                        ConfirmedPhotoView(
                            photo_no=p.photo_no,
                            shot_type=p.shot_type,
                            received_at=p.received_at,
                            label=p.label,
                            text=p.text,
                            thumbnail_key=p.thumbnail_key if full else None,
                            original_key=p.original_key if full else None,
                        )
                        for p in space_photos
                    ],
                )
            )
        return views
