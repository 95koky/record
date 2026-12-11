"""입주·퇴거 기록 확정 흐름."""

import hashlib

from ..domain import capture_rules, confirm_rules, progress_rules
from ..domain.models import Confirmation, RecordPhase
from .access import load_owned_record
from .models import (
    ConfirmRecordRequest,
    ConfirmRecordResponse,
    ErrorCode,
    IdempotencyScope,
    RecordError,
)
from .ports import AlertPort, ClockPort, IdGeneratorPort, PhotoStoragePort, RecordRepositoryPort

OPERATION_ID = "confirmRecord"


class ConfirmService:
    """기록 시점(입주·퇴거)을 값으로 받는 공통 확정 처리.

    서버에 저장된 초안으로 검사하고, 통과하면 저장소가 한 트랜잭션으로 잠금까지 저장함.
    확정은 링크 만들기를 부르지 않음(기록 → 전달확인 호출 없음).
    """

    def __init__(
        self,
        records: RecordRepositoryPort,
        storage: PhotoStoragePort,
        clock: ClockPort,
        ids: IdGeneratorPort,
        alerts: AlertPort,
    ):
        self.records, self.storage, self.clock, self.ids, self.alerts = records, storage, clock, ids, alerts

    def confirm_record(
        self, member_id: str, record_id: str, idempotency_key: str, request: ConfirmRecordRequest
    ) -> ConfirmRecordResponse:
        """기록을 확정·잠금함.

        동작: 같은 요청 키·이미 확정된 기록이면 첫 결과를 replayed로 돌려줌
            (동시 확정에서 진 요청은 firstConfirmation=false).
        예외: 404 없음, 403 주인 아님, 409 입주 미확정(퇴거 확정 때), 422 IDEMPOTENCY_KEY_REUSED(같은 키 다른 본문),
            422 CONFIRM_REQUIREMENTS_UNMET(필수 빠짐·지문값 불일치·파일 없음, 다시 올릴 공간 안내, 바뀐 것 없음).
        """
        record = load_owned_record(self.records, record_id, member_id)
        phase = RecordPhase(request.phase)
        scope = IdempotencyScope(member_id, OPERATION_ID, idempotency_key)
        digest = hashlib.sha256(f"{record_id}:{phase.value}".encode()).hexdigest()
        stored = self.records.find_idempotent_result(scope)
        if stored is not None:
            if stored.request_digest != digest:
                raise RecordError(ErrorCode.IDEMPOTENCY_KEY_REUSED, "같은 요청 키로 다른 요청을 보낼 수 없어요")
            return self._from_stored(record_id, phase, stored.result)
        if phase is RecordPhase.MOVE_OUT and record.move_in_confirmed_at is None:
            raise RecordError(ErrorCode.RECORD_NOT_CONFIRMED, "입주 기록을 먼저 확정해 주세요")
        if record.is_locked(phase):
            return self._replay_existing(record_id, phase)
        self._check_ready(record_id, phase)
        confirmation = self.records.confirm_atomically(
            record_id, phase, scope, digest, self.clock.now(), capture_rules.REQUIRED_SPACES
        )
        if confirmation is None:
            return self._replay_existing(record_id, phase)
        return self._response(confirmation, replayed=False, first_confirmation=confirmation.first_confirmation)

    def _check_ready(self, record_id: str, phase: RecordPhase) -> None:
        """서버에 저장된 초안으로 확정 가능한지 검사함(파일 존재 확인 포함). 불가이면 422와 실패 알림."""
        attempts = [p for p in self.records.find_photos(record_id) if p.phase is phase]
        states = progress_rules.build_space_states(self.records.find_space_entries(record_id), attempts, phase)
        check = confirm_rules.check_confirm(states, attempts, set())  # DB만으로 판단되는 검사를 저장소 확인보다 먼저 함
        if check.ok:
            counted_keys = [p.original_key for state in states for p in state.photos]
            missing = set(self.storage.find_missing(counted_keys)) if counted_keys else set()
            check = confirm_rules.check_confirm(states, attempts, missing)
        if not check.ok:
            trace_id = self.ids.new_trace_id()
            self.alerts.notify_failure("CONFIRM_REQUIREMENTS_UNMET", trace_id, phase.value)
            raise RecordError(
                ErrorCode.CONFIRM_REQUIREMENTS_UNMET,
                "다시 올릴 공간이 있어요",
                details={"spacesToReupload": [code.value for code in check.spaces_to_reupload]},
                trace_id=trace_id,
            )

    def _replay_existing(self, record_id: str, phase: RecordPhase) -> ConfirmRecordResponse:
        """이미 확정된 기록의 첫 확정 결과를 돌려줌. 이 요청은 처음 확정이 아니므로 firstConfirmation=false임."""
        confirmation = self.records.find_confirmation(record_id, phase)
        if confirmation is None:
            raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
        return self._response(confirmation, replayed=True, first_confirmation=False)

    def _from_stored(self, record_id: str, phase: RecordPhase, result: dict[str, object]) -> ConfirmRecordResponse:
        """같은 요청 키로 저장된 첫 결과를 replayed로 돌려줌(확정 시각은 첫 결과 그대로)."""
        confirmation = self.records.find_confirmation(record_id, phase)
        if confirmation is None:
            raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
        return self._response(
            confirmation, replayed=True, first_confirmation=bool(result.get("firstConfirmation", False))
        )

    @staticmethod
    def _response(confirmation: Confirmation, replayed: bool, first_confirmation: bool) -> ConfirmRecordResponse:
        """확정 결과를 응답으로 바꿈."""
        return ConfirmRecordResponse(
            record_id=confirmation.record_id,
            phase=confirmation.phase.value,  # type: ignore[arg-type]  # MOVE_IN·MOVE_OUT만 확정됨
            confirmed_at=confirmation.confirmed_at,
            first_confirmation=first_confirmation,
            locked_photo_count=confirmation.locked_photo_count,
            replayed=replayed,
        )
