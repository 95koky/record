"""입주 7일 안 추가 기록 등록 흐름."""

import hashlib
import json

from ..domain import confirm_rules, progress_rules
from ..domain.models import Addition, RecordPhase
from .access import load_owned_record
from .models import (
    AdditionRequest,
    AdditionResponse,
    ErrorCode,
    IdempotencyScope,
    RecordError,
)
from .ports import ClockPort, IdGeneratorPort, RecordRepositoryPort

OPERATION_ID = "registerAddition"


class AdditionService:
    """확정된 입주 기록에 추가 사진·글을 덧붙이고 바로 잠금. 핵심 지표는 다시 세지 않음."""

    def __init__(self, records: RecordRepositoryPort, clock: ClockPort, ids: IdGeneratorPort):
        self.records, self.clock, self.ids = records, clock, ids

    def register_addition(
        self, member_id: str, record_id: str, idempotency_key: str, request: AdditionRequest
    ) -> tuple[AdditionResponse, bool]:
        """추가 기록을 등록함. 반환값은 (응답, 새로 등록했는지).

        예외: 404 없음, 403 주인 아님, 409 RECORD_NOT_CONFIRMED(입주 미확정), 422 IDEMPOTENCY_KEY_REUSED,
            422 ADDITION_PERIOD_ENDED(8일째 0시 이후), 422 CONFIRM_REQUIREMENTS_UNMET(사진이 없거나 불일치),
            409 RECORD_LOCKED(같은 사진이 다른 요청에 이미 묶임).
        """
        record = load_owned_record(self.records, record_id, member_id)
        scope = IdempotencyScope(member_id, OPERATION_ID, idempotency_key)
        digest = hashlib.sha256(
            json.dumps([record_id, request.model_dump(mode="json", by_alias=True)], sort_keys=True).encode()
        ).hexdigest()
        stored = self.records.find_idempotent_result(scope)
        if stored is not None:
            return self._replay(stored.request_digest, digest, stored.result, record_id), False
        if record.move_in_confirmed_at is None:
            raise RecordError(ErrorCode.RECORD_NOT_CONFIRMED, "입주 기록을 먼저 확정해 주세요")
        now = self.clock.now()
        if not progress_rules.is_addition_open(record.move_in_date, now):
            raise RecordError(ErrorCode.ADDITION_PERIOD_ENDED, "추가 기록 기간이 끝났어요")
        photos = [p for p in self.records.find_photos(record_id) if p.phase is RecordPhase.ADDITION]
        photo_nos = list(dict.fromkeys(request.photo_nos))
        if not confirm_rules.addition_photos_valid(photos, photo_nos):
            raced = self.records.find_idempotent_result(scope)  # 같은 요청 키가 방금 먼저 끝나 사진이 묶였을 수 있음
            if raced is not None:
                return self._replay(raced.request_digest, digest, raced.result, record_id), False
            raise RecordError(
                ErrorCode.CONFIRM_REQUIREMENTS_UNMET,
                "먼저 올린 추가 사진을 확인해 주세요",
                details={"photoNos": photo_nos},
            )
        addition = Addition(
            addition_id=self.ids.new_id(),
            record_id=record_id,
            day_n=progress_rules.move_in_day_n(record.move_in_date, now.date()),
            registered_at=now,
            label=request.label,
            text=request.text,
            late_reason=request.late_reason,
        )
        saved = self.records.register_addition_atomically(addition, photo_nos, scope, digest)
        if saved is None:
            raced = self.records.find_idempotent_result(scope)
            if raced is not None:
                return self._replay(raced.request_digest, digest, raced.result, record_id), False
            raise RecordError(ErrorCode.RECORD_LOCKED, "이미 등록된 사진이 있어요")
        return (
            AdditionResponse(
                addition_id=saved.addition_id,
                record_id=record_id,
                day_n=saved.day_n,
                registered_at=saved.registered_at,
                locked_photo_nos=photo_nos,
                replayed=False,
            ),
            True,
        )

    @staticmethod
    def _replay(stored_digest: str, digest: str, result: dict[str, object], record_id: str) -> AdditionResponse:
        """저장된 첫 결과를 replayed로 돌려줌. 같은 키에 다른 본문이면 422."""
        if stored_digest != digest:
            raise RecordError(ErrorCode.IDEMPOTENCY_KEY_REUSED, "같은 요청 키로 다른 요청을 보낼 수 없어요")
        return AdditionResponse.model_validate({**result, "recordId": record_id, "replayed": True})
