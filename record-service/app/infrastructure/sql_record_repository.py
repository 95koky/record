"""PostgreSQL 기록 저장소 어댑터(SQLAlchemy Core, 직접 SQL. 계획서 D-09, 설계서 6장 쓰기 문장).

쓰기는 모두 한 트랜잭션이며 사진·확정·추가 기록은 기록 행을 `SELECT ... FOR UPDATE`로 먼저 잠가 차례로 처리함(ADR-014).
트리거가 던지는 `RECORD_LOCKED:` 오류는 RecordError(RECORD_LOCKED, 409)로 바꿈.
"""

import json
import logging
import uuid
from datetime import date, datetime

from sqlalchemy import Connection, Engine, RowMapping, text
from sqlalchemy.exc import DBAPIError, IntegrityError

from ..application.models import ErrorCode, IdempotencyScope, RecordError, StoredResult
from ..application.ports import RecordRepositoryPort
from ..domain import confirm_rules, progress_rules
from ..domain.models import (
    KST,
    Addition,
    Confirmation,
    DefectLabel,
    HashMatch,
    Photo,
    Record,
    RecordPhase,
    ShotType,
    SpaceCode,
    SpaceEntry,
    SpaceStatus,
)

logger = logging.getLogger(__name__)

LOCKED_MESSAGE = "확정 기록은 고치거나 지울 수 없어요"
_RECORD_COLUMNS = (
    "record_id, owner_member_id, address, address_detail, move_in_date, move_out_date, move_out_alert_dates, "
    "created_at, move_in_confirmed_at, move_out_confirmed_at"
)
_PHOTO_COLUMNS = (
    "photo_no, attempt_no, record_id, phase, space_code, space_status, shot_type, original_key, thumbnail_key, "
    "received_at, captured_at, client_hash, server_hash, hash_match, label, text, detail_saved_at, addition_id, "
    "deleted, locked"
)
_CONFIRMED_COLUMN = {RecordPhase.MOVE_IN: "move_in_confirmed_at", RecordPhase.MOVE_OUT: "move_out_confirmed_at"}


class _LostRace(Exception):
    """조건부 갱신에서 진 요청을 알리는 내부 신호. 트랜잭션을 되돌린 뒤 None으로 바뀜."""


def _kst(value: datetime | None) -> datetime | None:
    """저장소가 돌려준 시각을 한국 시간으로 맞춤."""
    return value.astimezone(KST) if value is not None else None


def _translate_locked(error: DBAPIError) -> RecordError | None:
    """트리거의 RECORD_LOCKED 거절을 서비스 오류로 바꿈. 그 밖의 오류면 None."""
    if "RECORD_LOCKED:" in str(error.orig):
        return RecordError(ErrorCode.RECORD_LOCKED, LOCKED_MESSAGE)
    return None


class SqlRecordRepository(RecordRepositoryPort):
    """RecordRepositoryPort를 rec 스키마 테이블로 구현함."""

    def __init__(self, engine: Engine):
        self.engine = engine

    # ---------- 기록 ----------

    def create_record(self, record: Record) -> Record:
        """기록 1건을 저장함."""
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO rec.record (record_id, owner_member_id, address, address_detail, move_in_date, "
                    "move_out_date, move_out_alert_dates, created_at) VALUES (:record_id, :owner, :address, :detail, "
                    ":move_in, :move_out, CAST(:alerts AS date[]), :created_at)"
                ),
                {
                    "record_id": record.record_id,
                    "owner": record.owner_member_id,
                    "address": record.address,
                    "detail": record.address_detail,
                    "move_in": record.move_in_date,
                    "move_out": record.move_out_date,
                    "alerts": list(record.move_out_alert_dates),
                    "created_at": record.created_at,
                },
            )
        return record

    def find_record(self, record_id: str) -> Record | None:
        """기록 1건을 찾음."""
        with self.engine.connect() as conn:
            row = (
                conn.execute(text(f"SELECT {_RECORD_COLUMNS} FROM rec.record WHERE record_id = :id"), {"id": record_id})
                .mappings()
                .first()
            )
        return self._to_record(row) if row else None

    def find_records_by_owner(self, member_id: str) -> list[Record]:
        """회원의 기록을 만든 날 최신순으로 돌려줌."""
        with self.engine.connect() as conn:
            rows = (
                conn.execute(
                    text(
                        f"SELECT {_RECORD_COLUMNS} FROM rec.record WHERE owner_member_id = :id ORDER BY created_at DESC"
                    ),
                    {"id": member_id},
                )
                .mappings()
                .all()
            )
        return [self._to_record(row) for row in rows]

    def update_move_out(self, record_id: str, move_out_date: date, alert_dates: list[date]) -> Record:
        """퇴거 예정일과 알림 날짜만 바꿈."""
        with self.engine.begin() as conn:
            row = (
                conn.execute(
                    text(
                        "UPDATE rec.record SET move_out_date = :move_out, "
                        "move_out_alert_dates = CAST(:alerts AS date[]) "
                        f"WHERE record_id = :id RETURNING {_RECORD_COLUMNS}"
                    ),
                    {"move_out": move_out_date, "alerts": alert_dates, "id": record_id},
                )
                .mappings()
                .one()
            )
        return self._to_record(row)

    # ---------- 공간 ----------

    def find_space_entries(self, record_id: str) -> list[SpaceEntry]:
        """기록의 모든 시점 공간 상태."""
        with self.engine.connect() as conn:
            rows = (
                conn.execute(
                    text(
                        "SELECT record_id, phase, space_code, status, updated_at FROM rec.space_entry "
                        "WHERE record_id = :id ORDER BY phase, space_code"
                    ),
                    {"id": record_id},
                )
                .mappings()
                .all()
            )
        return [self._to_entry(row) for row in rows]

    def save_space_status(
        self, record_id: str, phase: RecordPhase, space_code: SpaceCode, status: SpaceStatus, now: datetime
    ) -> SpaceEntry:
        """공간 상태를 저장함. 기록 행을 잠근 뒤 잠긴 시점이면 거절함."""
        try:
            with self.engine.begin() as conn:
                record = self._lock_record(conn, record_id)
                if self._phase_locked(record, phase):
                    raise RecordError(ErrorCode.RECORD_LOCKED, LOCKED_MESSAGE)
                self._upsert_entry(conn, record_id, phase, space_code, status, now)
        except DBAPIError as error:
            translated = _translate_locked(error)
            if translated:
                raise translated from error
            raise
        return SpaceEntry(record_id, phase, space_code, status, now)

    # ---------- 사진 ----------

    def find_photo(self, photo_no: str) -> Photo | None:
        """사진 번호의 가장 나중 올리기 시도."""
        with self.engine.connect() as conn:
            row = (
                conn.execute(
                    text(
                        f"SELECT {_PHOTO_COLUMNS} FROM rec.photo WHERE photo_no = :no ORDER BY attempt_no DESC LIMIT 1"
                    ),
                    {"no": photo_no},
                )
                .mappings()
                .first()
            )
        return self._to_photo(row) if row else None

    def find_photos(self, record_id: str) -> list[Photo]:
        """기록의 모든 사진 시도를 받은 시각 순으로 돌려줌."""
        with self.engine.connect() as conn:
            rows = (
                conn.execute(
                    text(
                        f"SELECT {_PHOTO_COLUMNS} FROM rec.photo WHERE record_id = :id ORDER BY received_at, attempt_no"
                    ),
                    {"id": record_id},
                )
                .mappings()
                .all()
            )
        return [self._to_photo(row) for row in rows]

    def save_photo(self, photo: Photo, max_per_space: int) -> tuple[Photo, bool]:
        """사진 정보를 기록 행 잠금 안에서 저장함(6.2)."""
        try:
            return self._save_photo_locked(photo, max_per_space)
        except IntegrityError as error:
            # 기록 행 잠금으로 차례가 정해져 드문 경우만 여기에 옴. 같은 사진 번호의 "일치" 줄이 있으면 그 결과를 돌려줌
            logger.warning("사진 저장 중 유일 제약 충돌, 기존 결과 확인: %s", type(error.orig).__name__)
            existing = self._find_match(photo.photo_no)
            if existing is not None and existing.record_id == photo.record_id:
                return existing, True
            raise
        except DBAPIError as error:
            translated = _translate_locked(error)
            if translated:
                raise translated from error
            raise

    def save_photo_detail(
        self, photo_no: str, label: DefectLabel | None, text_value: str | None, now: datetime
    ) -> Photo:
        """사진 1장의 이름표·줄글을 덮어씀(잠긴 사진은 거절)."""
        try:
            with self.engine.begin() as conn:
                row = self._lock_photo(conn, photo_no)
                conn.execute(
                    text(
                        "UPDATE rec.photo SET label = :label, text = :text, detail_saved_at = :now "
                        "WHERE photo_row_id = :row_id"
                    ),
                    {
                        "label": label.value if label else None,
                        "text": text_value,
                        "now": now,
                        "row_id": row["photo_row_id"],
                    },
                )
                updated = (
                    conn.execute(
                        text(f"SELECT {_PHOTO_COLUMNS} FROM rec.photo WHERE photo_row_id = :row_id"),
                        {"row_id": row["photo_row_id"]},
                    )
                    .mappings()
                    .one()
                )
        except DBAPIError as error:
            translated = _translate_locked(error)
            if translated:
                raise translated from error
            raise
        return self._to_photo(updated)

    def mark_photo_deleted(self, photo_no: str, now: datetime) -> None:
        """사진에 "지움" 표시를 함. 파일은 지우지 않음."""
        try:
            with self.engine.begin() as conn:
                row = self._lock_photo(conn, photo_no)
                if row["deleted"]:
                    return
                conn.execute(
                    text("UPDATE rec.photo SET deleted = TRUE, deleted_at = :now WHERE photo_row_id = :row_id"),
                    {"now": now, "row_id": row["photo_row_id"]},
                )
        except DBAPIError as error:
            translated = _translate_locked(error)
            if translated:
                raise translated from error
            raise

    # ---------- 같은 요청 키·확정·추가 기록 ----------

    def find_idempotent_result(self, scope: IdempotencyScope) -> StoredResult | None:
        """같은 요청 키의 첫 결과."""
        with self.engine.connect() as conn:
            row = (
                conn.execute(
                    text(
                        "SELECT request_digest, result FROM rec.idempotency_result "
                        "WHERE member_id = :member AND operation_id = :op AND idem_key = :key"
                    ),
                    {"member": scope.member_id, "op": scope.operation_id, "key": scope.key},
                )
                .mappings()
                .first()
            )
        return StoredResult(str(row["request_digest"]).strip(), dict(row["result"])) if row else None

    def find_confirmation(self, record_id: str, phase: RecordPhase) -> Confirmation | None:
        """시점별 확정 결과."""
        with self.engine.connect() as conn:
            row = (
                conn.execute(
                    text(
                        "SELECT record_id, phase, confirmed_at, first_confirmation, locked_photo_count, photo_hashes "
                        "FROM rec.confirmation WHERE record_id = :id AND phase = :phase"
                    ),
                    {"id": record_id, "phase": phase.value},
                )
                .mappings()
                .first()
            )
        if row is None:
            return None
        return Confirmation(
            record_id=str(row["record_id"]),
            phase=RecordPhase(row["phase"]),
            confirmed_at=row["confirmed_at"].astimezone(KST),
            first_confirmation=row["first_confirmation"],
            locked_photo_count=row["locked_photo_count"],
            photo_hashes=dict(row["photo_hashes"]),
        )

    def confirm_atomically(
        self,
        record_id: str,
        phase: RecordPhase,
        scope: IdempotencyScope,
        request_digest: str,
        confirmed_at: datetime,
        required_spaces: tuple[SpaceCode, ...],
    ) -> Confirmation | None:
        """확정(6.3). 기록 행 잠금 → 재검사 → 사진 잠금 → 확정 시각 조건부 갱신 → 확정 줄·같은 요청 키 결과 저장."""
        column = _CONFIRMED_COLUMN[phase]
        try:
            with self.engine.begin() as conn:
                record = self._lock_record(conn, record_id)
                if record[column] is not None:
                    raise _LostRace
                self._recheck_requirements(conn, record_id, phase)
                locked_rows = conn.execute(
                    text(
                        "UPDATE rec.photo SET locked = TRUE, locked_at = :at "
                        "WHERE record_id = :id AND phase = :phase AND hash_match = 'MATCH' "
                        "AND deleted = FALSE AND locked = FALSE RETURNING photo_no, server_hash"
                    ),
                    {"at": confirmed_at, "id": record_id, "phase": phase.value},
                ).all()
                hashes = {str(r[0]): str(r[1]) for r in locked_rows}
                updated = conn.execute(
                    text(f"UPDATE rec.record SET {column} = :at WHERE record_id = :id AND {column} IS NULL"),
                    {"at": confirmed_at, "id": record_id},
                )
                if updated.rowcount == 0:
                    raise _LostRace
                first = phase is RecordPhase.MOVE_IN
                conn.execute(
                    text(
                        "INSERT INTO rec.confirmation (record_id, phase, confirmed_at, first_confirmation, "
                        "locked_photo_count, photo_hashes) VALUES (:id, :phase, :at, :first, :count, "
                        "CAST(:hashes AS jsonb))"
                    ),
                    {
                        "id": record_id,
                        "phase": phase.value,
                        "at": confirmed_at,
                        "first": first,
                        "count": len(hashes),
                        "hashes": json.dumps(hashes),
                    },
                )
                self._insert_idempotency(
                    conn,
                    scope,
                    request_digest,
                    {
                        "firstConfirmation": first,
                        "lockedPhotoCount": len(hashes),
                        "confirmedAt": confirmed_at.isoformat(),
                    },
                    confirmed_at,
                )
        except _LostRace:
            return None
        except DBAPIError as error:
            translated = _translate_locked(error)
            if translated:
                raise translated from error
            raise
        return Confirmation(record_id, phase, confirmed_at, first, len(hashes), hashes)

    def find_additions(self, record_id: str) -> list[Addition]:
        """기록의 추가 기록을 등록 순으로 돌려줌."""
        with self.engine.connect() as conn:
            rows = (
                conn.execute(
                    text(
                        "SELECT addition_id, record_id, day_n, registered_at, label, text, late_reason "
                        "FROM rec.addition WHERE record_id = :id ORDER BY registered_at"
                    ),
                    {"id": record_id},
                )
                .mappings()
                .all()
            )
        return [
            Addition(
                addition_id=str(r["addition_id"]),
                record_id=str(r["record_id"]),
                day_n=r["day_n"],
                registered_at=r["registered_at"].astimezone(KST),
                label=DefectLabel(r["label"]) if r["label"] else None,
                text=r["text"],
                late_reason=r["late_reason"],
            )
            for r in rows
        ]

    def register_addition_atomically(
        self, addition: Addition, photo_nos: list[str], scope: IdempotencyScope, request_digest: str
    ) -> Addition | None:
        """추가 기록 등록(6.4). 기록 행 잠금 → 추가 기록 저장 → 사진 묶기·잠금 → 같은 요청 키 결과 저장."""
        try:
            with self.engine.begin() as conn:
                self._lock_record(conn, addition.record_id)
                conn.execute(
                    text(
                        "INSERT INTO rec.addition (addition_id, record_id, day_n, registered_at, label, text, "
                        "late_reason) VALUES (:aid, :rid, :day_n, :at, :label, :text, :late)"
                    ),
                    {
                        "aid": addition.addition_id,
                        "rid": addition.record_id,
                        "day_n": addition.day_n,
                        "at": addition.registered_at,
                        "label": addition.label.value if addition.label else None,
                        "text": addition.text,
                        "late": addition.late_reason,
                    },
                )
                updated = conn.execute(
                    text(
                        "UPDATE rec.photo SET addition_id = :aid, locked = TRUE, locked_at = :at "
                        "WHERE record_id = :rid AND phase = 'ADDITION' AND photo_no = ANY(:nos) "
                        "AND hash_match = 'MATCH' AND deleted = FALSE AND addition_id IS NULL"
                    ),
                    {
                        "aid": addition.addition_id,
                        "at": addition.registered_at,
                        "rid": addition.record_id,
                        "nos": [uuid.UUID(no) for no in photo_nos],
                    },
                )
                if updated.rowcount != len(photo_nos):
                    raise _LostRace
                self._insert_idempotency(
                    conn,
                    scope,
                    request_digest,
                    {
                        "additionId": addition.addition_id,
                        "dayN": addition.day_n,
                        "registeredAt": addition.registered_at.isoformat(),
                        "lockedPhotoNos": photo_nos,
                    },
                    addition.registered_at,
                )
        except _LostRace:
            return None
        except DBAPIError as error:
            translated = _translate_locked(error)
            if translated:
                raise translated from error
            raise
        return addition

    def ping(self) -> bool:
        """저장소에 닿는지 확인함. 실패하면 False."""
        try:
            with self.engine.connect() as conn:
                conn.execute(text("SELECT 1"))
        except DBAPIError:
            return False
        return True

    # ---------- 내부 도우미 ----------

    def _save_photo_locked(self, photo: Photo, max_per_space: int) -> tuple[Photo, bool]:
        """기록 행을 잠근 트랜잭션 안에서 사진을 저장함."""
        with self.engine.begin() as conn:
            record = self._lock_record(conn, photo.record_id)
            if photo.phase in _CONFIRMED_COLUMN and self._phase_locked(record, photo.phase):
                raise RecordError(ErrorCode.RECORD_LOCKED, LOCKED_MESSAGE)
            attempts = (
                conn.execute(
                    text(f"SELECT {_PHOTO_COLUMNS} FROM rec.photo WHERE photo_no = :no ORDER BY attempt_no"),
                    {"no": photo.photo_no},
                )
                .mappings()
                .all()
            )
            if attempts:
                if str(attempts[0]["record_id"]) != photo.record_id:
                    raise RecordError(ErrorCode.FORBIDDEN_NOT_OWNER, "내 기록만 볼 수 있어요")
                matched = next((a for a in attempts if a["hash_match"] == HashMatch.MATCH.value), None)
                if matched is not None:
                    return self._to_photo(matched), True
            if photo.hash_match is HashMatch.MATCH:
                counted = conn.execute(
                    text(
                        "SELECT count(*) FROM rec.photo WHERE record_id = :rid AND phase = :phase "
                        "AND space_code = :space AND hash_match = 'MATCH' AND deleted = FALSE AND photo_no <> :no"
                    ),
                    {
                        "rid": photo.record_id,
                        "phase": photo.phase.value,
                        "space": photo.space_code.value,
                        "no": photo.photo_no,
                    },
                ).scalar_one()
                if counted >= max_per_space:
                    raise RecordError(ErrorCode.SPACE_PHOTO_LIMIT_EXCEEDED, "이 공간은 5장까지 남길 수 있어요")
            saved = (
                conn.execute(
                    text(
                        "INSERT INTO rec.photo (photo_no, attempt_no, record_id, phase, space_code, space_status, "
                        "shot_type, original_key, thumbnail_key, received_at, captured_at, client_hash, server_hash, "
                        "hash_match) SELECT :no, COALESCE(MAX(p.attempt_no), 0) + 1, :rid, :phase, :space, :status, "
                        ":shot, :okey, :tkey, :received, :captured, :chash, :shash, :match FROM rec.photo p "
                        f"WHERE p.photo_no = :no RETURNING {_PHOTO_COLUMNS}"
                    ),
                    {
                        "no": photo.photo_no,
                        "rid": photo.record_id,
                        "phase": photo.phase.value,
                        "space": photo.space_code.value,
                        "status": photo.space_status.value,
                        "shot": photo.shot_type.value,
                        "okey": photo.original_key,
                        "tkey": photo.thumbnail_key,
                        "received": photo.received_at,
                        "captured": photo.captured_at,
                        "chash": photo.client_hash,
                        "shash": photo.server_hash,
                        "match": photo.hash_match.value,
                    },
                )
                .mappings()
                .one()
            )
            if photo.phase in _CONFIRMED_COLUMN:
                self._upsert_entry(
                    conn, photo.record_id, photo.phase, photo.space_code, photo.space_status, photo.received_at
                )
        return self._to_photo(saved), False

    def _find_match(self, photo_no: str) -> Photo | None:
        """같은 사진 번호의 "일치" 줄을 찾음."""
        with self.engine.connect() as conn:
            row = (
                conn.execute(
                    text(f"SELECT {_PHOTO_COLUMNS} FROM rec.photo WHERE photo_no = :no AND hash_match = 'MATCH'"),
                    {"no": photo_no},
                )
                .mappings()
                .first()
            )
        return self._to_photo(row) if row else None

    def _lock_record(self, conn: Connection, record_id: str) -> RowMapping:
        """기록 행을 잠금(FOR UPDATE)으로 읽음. 없으면 RESOURCE_NOT_FOUND."""
        row = (
            conn.execute(
                text(
                    "SELECT record_id, move_in_confirmed_at, move_out_confirmed_at FROM rec.record "
                    "WHERE record_id = :id FOR UPDATE"
                ),
                {"id": record_id},
            )
            .mappings()
            .first()
        )
        if row is None:
            raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
        return row

    def _lock_photo(self, conn: Connection, photo_no: str) -> RowMapping:
        """사진의 기록 행을 잠그고 가장 나중 시도를 읽음. 잠긴 사진이면 RECORD_LOCKED."""
        found = conn.execute(
            text("SELECT record_id FROM rec.photo WHERE photo_no = :no LIMIT 1"), {"no": photo_no}
        ).first()
        if found is None:
            raise RecordError(ErrorCode.RESOURCE_NOT_FOUND, "찾을 수 없어요")
        record = self._lock_record(conn, str(found[0]))
        row = (
            conn.execute(
                text(
                    "SELECT photo_row_id, phase, deleted, locked FROM rec.photo WHERE photo_no = :no "
                    "ORDER BY attempt_no DESC LIMIT 1"
                ),
                {"no": photo_no},
            )
            .mappings()
            .one()
        )
        phase = RecordPhase(row["phase"])
        if row["locked"] or (phase in _CONFIRMED_COLUMN and self._phase_locked(record, phase)):
            raise RecordError(ErrorCode.RECORD_LOCKED, LOCKED_MESSAGE)
        return row

    @staticmethod
    def _phase_locked(record: RowMapping, phase: RecordPhase) -> bool:
        """잠근 읽은 기록 행에서 시점이 확정되었는지 판단함."""
        column = _CONFIRMED_COLUMN.get(phase)
        return column is not None and record[column] is not None

    def _upsert_entry(
        self,
        conn: Connection,
        record_id: str,
        phase: RecordPhase,
        space_code: SpaceCode,
        status: SpaceStatus,
        now: datetime,
    ) -> None:
        """공간 상태를 넣거나 덮어씀."""
        conn.execute(
            text(
                "INSERT INTO rec.space_entry (record_id, phase, space_code, status, updated_at) "
                "VALUES (:rid, :phase, :space, :status, :now) "
                "ON CONFLICT (record_id, phase, space_code) DO UPDATE SET status = EXCLUDED.status, "
                "updated_at = EXCLUDED.updated_at"
            ),
            {"rid": record_id, "phase": phase.value, "space": space_code.value, "status": status.value, "now": now},
        )

    def _recheck_requirements(self, conn: Connection, record_id: str, phase: RecordPhase) -> None:
        """잠금 안에서 필수 공간 채움을 다시 셈. 모자라면 CONFIRM_REQUIREMENTS_UNMET(되돌림)."""
        photo_rows = (
            conn.execute(
                text(f"SELECT {_PHOTO_COLUMNS} FROM rec.photo WHERE record_id = :id AND phase = :phase"),
                {"id": record_id, "phase": phase.value},
            )
            .mappings()
            .all()
        )
        entry_rows = (
            conn.execute(
                text(
                    "SELECT record_id, phase, space_code, status, updated_at FROM rec.space_entry WHERE record_id = :id"
                ),
                {"id": record_id},
            )
            .mappings()
            .all()
        )
        attempts = [self._to_photo(r) for r in photo_rows]
        states = progress_rules.build_space_states([self._to_entry(r) for r in entry_rows], attempts, phase)
        check = confirm_rules.check_confirm(states, attempts, set())
        if not check.ok:
            raise RecordError(
                ErrorCode.CONFIRM_REQUIREMENTS_UNMET,
                "다시 올릴 공간이 있어요",
                details={"spacesToReupload": [code.value for code in check.spaces_to_reupload]},
            )

    @staticmethod
    def _insert_idempotency(
        conn: Connection, scope: IdempotencyScope, digest: str, result: dict[str, object], created_at: datetime
    ) -> None:
        """같은 요청 키 결과를 저장함."""
        conn.execute(
            text(
                "INSERT INTO rec.idempotency_result (member_id, operation_id, idem_key, request_digest, result, "
                "created_at) VALUES (:member, :op, :key, :digest, CAST(:result AS jsonb), :at)"
            ),
            {
                "member": scope.member_id,
                "op": scope.operation_id,
                "key": scope.key,
                "digest": digest,
                "result": json.dumps(result),
                "at": created_at,
            },
        )

    @staticmethod
    def _to_record(row: RowMapping) -> Record:
        """행을 도메인 기록으로 바꿈."""
        return Record(
            record_id=str(row["record_id"]),
            owner_member_id=str(row["owner_member_id"]),
            address=row["address"],
            address_detail=row["address_detail"],
            move_in_date=row["move_in_date"],
            move_out_date=row["move_out_date"],
            move_out_alert_dates=tuple(row["move_out_alert_dates"] or ()),
            created_at=row["created_at"].astimezone(KST),
            move_in_confirmed_at=_kst(row["move_in_confirmed_at"]),
            move_out_confirmed_at=_kst(row["move_out_confirmed_at"]),
        )

    @staticmethod
    def _to_entry(row: RowMapping) -> SpaceEntry:
        """행을 도메인 공간 상태로 바꿈."""
        return SpaceEntry(
            record_id=str(row["record_id"]),
            phase=RecordPhase(row["phase"]),
            space_code=SpaceCode(row["space_code"]),
            status=SpaceStatus(row["status"]),
            updated_at=row["updated_at"].astimezone(KST),
        )

    @staticmethod
    def _to_photo(row: RowMapping) -> Photo:
        """행을 도메인 사진으로 바꿈."""
        return Photo(
            photo_no=str(row["photo_no"]),
            attempt_no=row["attempt_no"],
            record_id=str(row["record_id"]),
            phase=RecordPhase(row["phase"]),
            space_code=SpaceCode(row["space_code"]),
            space_status=SpaceStatus(row["space_status"]),
            shot_type=ShotType(row["shot_type"]),
            original_key=row["original_key"],
            thumbnail_key=row["thumbnail_key"],
            received_at=row["received_at"].astimezone(KST),
            captured_at=_kst(row["captured_at"]),
            client_hash=str(row["client_hash"]),
            server_hash=str(row["server_hash"]),
            hash_match=HashMatch(row["hash_match"]),
            label=DefectLabel(row["label"]) if row["label"] else None,
            text=row["text"],
            detail_saved_at=_kst(row["detail_saved_at"]),
            addition_id=str(row["addition_id"]) if row["addition_id"] else None,
            deleted=row["deleted"],
            locked=row["locked"],
        )
