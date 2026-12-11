"""촬영 구역 비즈니스 흐름: 공간 상태, 사진 올리기, 상세 기록, 확정 전 사진 지우기."""

from datetime import datetime

from ..domain import capture_rules
from ..domain.models import (
    HashMatch,
    Photo,
    Record,
    RecordPhase,
    ShotType,
    SpaceCode,
    SpaceStatus,
)
from ..domain.progress_rules import is_addition_open
from .access import load_owned_record
from .models import (
    DefectDetailRequest,
    DefectDetailResponse,
    ErrorCode,
    FieldError,
    PhotoUploadResponse,
    RecordError,
    SpaceStatusRequest,
    SpaceStatusResponse,
    StoredPhotoKeys,
)
from .ports import (
    AlertPort,
    ClockPort,
    IdGeneratorPort,
    ImageInspectorPort,
    PhotoStoragePort,
    RecordRepositoryPort,
)

LOCKED_MESSAGE = "확정 기록은 고치거나 지울 수 없어요"


class CaptureService:
    """공간 상태·사진·상세 기록을 다룸. 5장 상한·잠금은 저장소가 기록 행 잠금 안에서 최종 판정함."""

    def __init__(
        self,
        records: RecordRepositoryPort,
        storage: PhotoStoragePort,
        inspector: ImageInspectorPort,
        clock: ClockPort,
        ids: IdGeneratorPort,
        alerts: AlertPort,
    ):
        self.records, self.storage, self.inspector = records, storage, inspector
        self.clock, self.ids, self.alerts = clock, ids, alerts

    def set_space_status(
        self, member_id: str, record_id: str, space_code: SpaceCode, request: SpaceStatusRequest
    ) -> SpaceStatusResponse:
        """공간 한 칸의 상태를 저장함(해당 없음·주방 없음을 사진 없이 남기는 길).

        예외: 주인 아님 403(없는 기록 포함), 잠긴 시점 409 RECORD_LOCKED,
            현관·방·욕실의 해당 없음 422 SPACE_STATUS_NOT_ALLOWED.
        """
        record = load_owned_record(self.records, record_id, member_id, missing_as_forbidden=True)
        phase = RecordPhase(request.phase)
        if record.is_locked(phase):
            raise RecordError(ErrorCode.RECORD_LOCKED, LOCKED_MESSAGE)
        if not capture_rules.status_allowed(space_code, request.status):
            raise RecordError(ErrorCode.SPACE_STATUS_NOT_ALLOWED, "이 공간은 해당 없음으로 둘 수 없어요")
        entry = self.records.save_space_status(record_id, phase, space_code, request.status, self.clock.now())
        counted = [
            p
            for p in capture_rules.latest_attempts(
                [p for p in self.records.find_photos(record_id) if p.phase is phase and p.space_code is space_code]
            )
            if capture_rules.is_counted(p)
        ]
        filled = capture_rules.is_filled(entry.status, counted)
        return SpaceStatusResponse(
            record_id=record_id, space_code=space_code, phase=request.phase, status=entry.status, filled=filled
        )

    def upload_photo(
        self,
        member_id: str,
        record_id: str,
        content: bytes,
        content_type: str | None,
        photo_no: str,
        space_code: SpaceCode,
        space_status: SpaceStatus,
        shot_type: ShotType,
        phase: RecordPhase,
        captured_at: datetime | None,
        client_hash: str,
    ) -> tuple[PhotoUploadResponse, bool]:
        """사진 1장을 받아 지문값을 대조하고 원본·작은 사본을 저장함.

        반환값: (응답, 새로 저장했는지). 같은 사진 번호가 이미 "일치"이면 저장하지 않고 (첫 결과, False).
        예외(검사 순서): 400 capturedAt 시간대 없음 → 403 주인 아님 → 409 잠김·미확정 → 415 사진 아님
            → 422 위치값·해당 없음 불허·덧붙이기 마감 → 409 5장 초과 → 503 저장 실패(실패 알림 비동기).
        """
        if captured_at is not None and captured_at.tzinfo is None:
            raise RecordError(
                ErrorCode.VALIDATION_FAILED,
                "입력값을 확인해 주세요",
                field_errors=[FieldError(field="capturedAt", reason="시간대(+09:00)가 필요해요")],
            )
        record = load_owned_record(self.records, record_id, member_id, missing_as_forbidden=True)
        existing = self.records.find_photo(photo_no)
        if existing is not None:
            if existing.record_id != record_id:
                raise RecordError(ErrorCode.FORBIDDEN_NOT_OWNER, "내 기록만 볼 수 있어요")
            if existing.hash_match is HashMatch.MATCH:
                return self._upload_response(existing, duplicate=True), False
        self._check_phase_open(record, phase)
        content_kind = (content_type or "").lower()
        if not content_kind.startswith("image/"):
            raise RecordError(ErrorCode.UNSUPPORTED_FILE_TYPE, "사진 파일만 올릴 수 있어요")
        info = self.inspector.inspect(content)
        if info.media_type is None:
            raise RecordError(ErrorCode.UNSUPPORTED_FILE_TYPE, "사진 파일만 올릴 수 있어요")
        if info.has_location:
            raise RecordError(
                ErrorCode.PHOTO_HAS_LOCATION, "위치 정보가 든 사진은 올릴 수 없어요. 앱 카메라로 다시 찍어 주세요"
            )
        if not capture_rules.status_allowed(space_code, space_status):
            raise RecordError(ErrorCode.SPACE_STATUS_NOT_ALLOWED, "이 공간은 해당 없음으로 둘 수 없어요")
        server_hash = capture_rules.sha256_hex(content)
        hash_match = capture_rules.decide_hash_match(client_hash, server_hash)
        if hash_match is HashMatch.MATCH:
            self._check_space_photo_limit(record_id, phase, space_code, photo_no)  # 저장소에 쓰기 전에 DB로 먼저 판단
        keys = self._store_file(record_id, photo_no, content, info.media_type)
        photo = Photo(
            photo_no=photo_no,
            attempt_no=1,
            record_id=record_id,
            phase=phase,
            space_code=space_code,
            space_status=space_status,
            shot_type=shot_type,
            original_key=keys.original_key,
            thumbnail_key=keys.thumbnail_key,
            received_at=self.clock.now(),
            captured_at=captured_at,
            client_hash=client_hash.lower(),
            server_hash=server_hash,
            hash_match=hash_match,
        )
        saved, duplicate = self.records.save_photo(photo, capture_rules.MAX_PHOTOS_PER_SPACE)
        return self._upload_response(saved, duplicate=duplicate), not duplicate

    def save_defect_detail(self, member_id: str, photo_no: str, request: DefectDetailRequest) -> DefectDetailResponse:
        """사진 1장의 흠 이름표·줄글을 덮어씀. 검사 순서: 404 → 403 → 409(확정 뒤 거절)."""
        photo, _record = self._load_owned_photo(member_id, photo_no)
        now = self.clock.now()
        saved = self.records.save_photo_detail(photo.photo_no, request.label, request.text, now)
        return DefectDetailResponse(
            photo_no=saved.photo_no, label=saved.label, text=saved.text, saved_at=saved.detail_saved_at or now
        )

    def delete_draft_photo(self, member_id: str, photo_no: str) -> None:
        """확정 전 사진에 "지움" 표시를 함(진행판 숫자에서 빠짐). 검사 순서: 404 → 403 → 409."""
        photo, _record = self._load_owned_photo(member_id, photo_no)
        self.records.mark_photo_deleted(photo.photo_no, self.clock.now())

    def _load_owned_photo(self, member_id: str, photo_no: str) -> tuple[Photo, Record]:
        """사진과 그 기록을 찾아 주인·잠금을 확인함."""
        photo = self.records.find_photo(photo_no)
        if photo is None:
            raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
        record = load_owned_record(self.records, photo.record_id, member_id)
        if photo.locked or record.is_locked(photo.phase):
            raise RecordError(ErrorCode.RECORD_LOCKED, LOCKED_MESSAGE)
        return photo, record

    def _check_phase_open(self, record: Record, phase: RecordPhase) -> None:
        """올릴 수 있는 시점인지 확인함. 입주·퇴거는 확정 전, 추가는 입주 확정 뒤 마감 전이어야 함."""
        if phase is RecordPhase.ADDITION:
            if record.move_in_confirmed_at is None:
                raise RecordError(ErrorCode.RECORD_NOT_CONFIRMED, "입주 기록을 먼저 확정해 주세요")
            if not is_addition_open(record.move_in_date, self.clock.now()):
                raise RecordError(ErrorCode.ADDITION_PERIOD_ENDED, "추가 기록 기간이 끝났어요")
        elif record.is_locked(phase):
            raise RecordError(ErrorCode.RECORD_LOCKED, LOCKED_MESSAGE)

    def _check_space_photo_limit(
        self, record_id: str, phase: RecordPhase, space_code: SpaceCode, photo_no: str
    ) -> None:
        """공간당 채운 사진 상한(5장)을 저장소에 쓰기 전에 확인함. 최종 판정은 저장소가 기록 행 잠금 안에서 다시 함.

        예외: 이미 5장이면 RecordError(SPACE_PHOTO_LIMIT_EXCEEDED, 409).
        """
        counted = [
            p
            for p in self.records.find_photos(record_id)
            if p.phase is phase and p.space_code is space_code and p.photo_no != photo_no
            if capture_rules.is_counted(p)
        ]
        if len(counted) >= capture_rules.MAX_PHOTOS_PER_SPACE:
            raise RecordError(ErrorCode.SPACE_PHOTO_LIMIT_EXCEEDED, "이 공간은 5장까지 남길 수 있어요")

    def _store_file(self, record_id: str, photo_no: str, content: bytes, media_type: str) -> StoredPhotoKeys:
        """사진 저장소에 쓰고, 저장 실패면 실패 알림(비동기)을 보낸 뒤 오류를 그대로 올림."""
        try:
            return self.storage.save_photo(record_id, photo_no, content, media_type)
        except RecordError as error:
            if error.code is ErrorCode.PHOTO_STORE_FAILED:
                trace_id = error.trace_id or self.ids.new_trace_id()
                error.trace_id = trace_id
                self.alerts.notify_failure("PHOTO_STORE_FAILED", trace_id, "사진 저장 실패")
            raise

    @staticmethod
    def _upload_response(photo: Photo, duplicate: bool) -> PhotoUploadResponse:
        """저장된 사진을 올리기 응답으로 바꿈."""
        return PhotoUploadResponse(
            photo_no=photo.photo_no,
            received_at=photo.received_at,
            hash_match=photo.hash_match,
            counted_as_filled=capture_rules.is_counted(photo),
            duplicate=duplicate,
        )
