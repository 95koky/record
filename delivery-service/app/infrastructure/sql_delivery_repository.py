"""PostgreSQL 전달확인 저장소 어댑터. SQLAlchemy Core의 text() 문장으로 설계서 6장의 쓰기 문장을 그대로 실행함."""

import json
import logging
from datetime import datetime
from typing import Any

from sqlalchemy import Connection, Engine, RowMapping, text
from sqlalchemy.exc import DBAPIError, IntegrityError

from ..application.models import DeliveryError, ErrorCode, IdempotencyScope, IdempotentResult
from ..application.ports import DeliveryRepositoryPort
from ..domain.models import (
    AccessStep,
    DeliveryChannel,
    DeliveryLine,
    DraftKind,
    ResponseKind,
    ResponseLine,
    ResponseTargetValue,
    ShareLink,
    ViewTotals,
)

logger = logging.getLogger(__name__)

# 트리거가 거절할 때 오류 메시지 머리에 붙는 표지(설계서 4장)
_RESPONDED_MARK = "LANDLORD_ALREADY_RESPONDED:"
_APPEND_ONLY_MARK = "APPEND_ONLY:"
# 같은 요청 키 결과 저장이 기본키 충돌로 거절될 때의 제약 이름
_IDEMPOTENCY_PK = "pk_idempotency_result"

_LINK_COLUMNS = "link_id, record_id, token, created_at, revoked_at, bound_member_id, bound_at"
_RESPONSE_COLUMNS = (
    "r.response_id, r.link_id, r.member_id, r.kind, r.target_scope, r.target_section, r.target_space_code, "
    "r.target_photo_no, r.target_addition_id, r.text, r.photo_keys, r.responded_at"
)


def _opt(value: object) -> str | None:
    return None if value is None else str(value)


def _violation_message(error: DBAPIError) -> str:
    """DB 오류의 핵심 메시지를 꺼냄. 트리거가 RAISE한 메시지 머리를 판정하는 데 씀."""
    diag = getattr(error.orig, "diag", None)
    return str(getattr(diag, "message_primary", "") or "")


def _link_from_row(row: RowMapping) -> ShareLink:
    return ShareLink(
        link_id=str(row["link_id"]),
        record_id=str(row["record_id"]),
        token=row["token"],
        created_at=row["created_at"],
        revoked_at=row["revoked_at"],
        bound_member_id=_opt(row["bound_member_id"]),
        bound_at=row["bound_at"],
    )


def _response_from_row(row: RowMapping) -> ResponseLine:
    target = ResponseTargetValue(
        scope=row["target_scope"],
        section=row["target_section"],
        space_code=row["target_space_code"],
        photo_no=_opt(row["target_photo_no"]),
        addition_id=_opt(row["target_addition_id"]),
    )
    return ResponseLine(
        response_id=str(row["response_id"]),
        link_id=str(row["link_id"]),
        member_id=str(row["member_id"]),
        kind=ResponseKind(row["kind"]),
        target=target,
        text=row["text"],
        photo_keys=tuple(row["photo_keys"] or ()),
        responded_at=row["responded_at"],
    )


class SqlDeliveryRepository(DeliveryRepositoryPort):
    """DeliveryRepositoryPort를 PostgreSQL(dlv 스키마)로 구현함. 메서드마다 트랜잭션을 열고 닫음."""

    def __init__(self, engine: Engine):
        self.engine = engine

    # ---------- 링크 ----------

    def find_active_link_by_record(self, record_id: str) -> ShareLink | None:
        """기록의 사용 중 링크를 조회함."""
        with self.engine.connect() as conn:
            row = (
                conn.execute(
                    text(
                        f"SELECT {_LINK_COLUMNS} FROM dlv.share_link "
                        "WHERE record_id = :record_id AND revoked_at IS NULL"
                    ),
                    {"record_id": record_id},
                )
                .mappings()
                .first()
            )
        return None if row is None else _link_from_row(row)

    def find_link_by_token(self, token: str) -> ShareLink | None:
        """링크 값으로 링크를 조회함(폐기된 링크 포함)."""
        with self.engine.connect() as conn:
            row = (
                conn.execute(text(f"SELECT {_LINK_COLUMNS} FROM dlv.share_link WHERE token = :token"), {"token": token})
                .mappings()
                .first()
            )
        return None if row is None else _link_from_row(row)

    def save_link_if_absent(self, link: ShareLink) -> ShareLink:
        """설계서 6.1: 사용 중 링크가 없을 때만 넣고, 먼저 저장된 링크를 돌려줌."""
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO dlv.share_link (link_id, record_id, token, created_at) "
                    "VALUES (:link_id, :record_id, :token, :created_at) "
                    "ON CONFLICT (record_id) WHERE revoked_at IS NULL DO NOTHING"
                ),
                {
                    "link_id": link.link_id,
                    "record_id": link.record_id,
                    "token": link.token,
                    "created_at": link.created_at,
                },
            )
            row = (
                conn.execute(
                    text(
                        f"SELECT {_LINK_COLUMNS} FROM dlv.share_link "
                        "WHERE record_id = :record_id AND revoked_at IS NULL"
                    ),
                    {"record_id": link.record_id},
                )
                .mappings()
                .one()
            )
        return _link_from_row(row)

    def reissue_link_atomically(self, record_id: str, new_link: ShareLink, revoked_at: datetime) -> ShareLink | None:
        """설계서 6.2: 폐기와 새 링크 저장을 한 트랜잭션으로 함. 응답이 있으면 트리거가 거절해 None을 돌려줌."""
        try:
            with self.engine.begin() as conn:
                # 같은 기록의 동시 새 링크 만들기를 차례로 처리함. 줄 잠금만으로는 다른 요청이 막 넣은 새 줄이
                # 보이지 않아 유일 제약(uq_share_link_active) 충돌이 나므로, 기록 번호 잠금을 트랜잭션 끝까지 먼저 잡음
                conn.execute(text("SELECT pg_advisory_xact_lock(hashtext(:record_id))"), {"record_id": record_id})
                # 사용 중 링크 줄을 잠가 같은 기록의 동시 고치기가 차례로 처리되게 함(C-09)
                conn.execute(
                    text(
                        "SELECT link_id FROM dlv.share_link "
                        "WHERE record_id = :record_id AND revoked_at IS NULL FOR UPDATE"
                    ),
                    {"record_id": record_id},
                )
                conn.execute(
                    text(
                        "UPDATE dlv.share_link SET revoked_at = :revoked_at "
                        "WHERE record_id = :record_id AND revoked_at IS NULL"
                    ),
                    {"revoked_at": revoked_at, "record_id": record_id},
                )
                conn.execute(
                    text(
                        "INSERT INTO dlv.share_link (link_id, record_id, token, created_at) "
                        "VALUES (:link_id, :record_id, :token, :created_at)"
                    ),
                    {
                        "link_id": new_link.link_id,
                        "record_id": record_id,
                        "token": new_link.token,
                        "created_at": revoked_at,
                    },
                )
        except DBAPIError as error:
            if _violation_message(error).startswith(_RESPONDED_MARK):
                return None
            raise
        return ShareLink(new_link.link_id, record_id, new_link.token, revoked_at)

    def unbind_viewer_if_no_response(self, link_id: str) -> bool:
        """설계서 6.4: 묶인 계정을 비움. 응답이 있어 트리거가 거절하면 False임."""
        try:
            with self.engine.begin() as conn:
                conn.execute(
                    text("SELECT link_id FROM dlv.share_link WHERE link_id = :link_id FOR UPDATE"), {"link_id": link_id}
                )
                conn.execute(
                    text(
                        "UPDATE dlv.share_link SET bound_member_id = NULL, bound_at = NULL "
                        "WHERE link_id = :link_id AND bound_member_id IS NOT NULL"
                    ),
                    {"link_id": link_id},
                )
        except DBAPIError as error:
            if _violation_message(error).startswith(_RESPONDED_MARK):
                return False
            raise
        return True

    def bind_viewer_if_unbound(self, link_id: str, member_id: str, bound_at: datetime) -> bool:
        """설계서 6.3: 묶인 계정이 비어 있을 때만 묶는 조건부 갱신. 갱신된 줄이 있으면 True임."""
        with self.engine.begin() as conn:
            result = conn.execute(
                text(
                    "UPDATE dlv.share_link SET bound_member_id = :member_id, bound_at = :bound_at "
                    "WHERE link_id = :link_id AND bound_member_id IS NULL AND revoked_at IS NULL"
                ),
                {"member_id": member_id, "bound_at": bound_at, "link_id": link_id},
            )
        return result.rowcount == 1

    # ---------- 열람·단계 ----------

    def upsert_view(self, link_id: str, member_id: str, viewed_at: datetime) -> None:
        """설계서 6.5: 열람 요약을 쌓음. first_viewed_at은 갱신하지 않음."""
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO dlv.view_summary (link_id, member_id, first_viewed_at, last_viewed_at, view_count) "
                    "VALUES (:link_id, :member_id, :viewed_at, :viewed_at, 1) "
                    "ON CONFLICT (link_id, member_id) DO UPDATE "
                    "SET last_viewed_at = EXCLUDED.last_viewed_at, view_count = dlv.view_summary.view_count + 1"
                ),
                {"link_id": link_id, "member_id": member_id, "viewed_at": viewed_at},
            )

    def append_access_step(self, link_id: str, step: AccessStep, member_id: str | None, occurred_at: datetime) -> None:
        """단계 줄을 쌓고 바로 확정함."""
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO dlv.access_step_line (link_id, step, member_id, occurred_at) "
                    "VALUES (:link_id, :step, :member_id, :occurred_at)"
                ),
                {"link_id": link_id, "step": step.value, "member_id": member_id, "occurred_at": occurred_at},
            )

    # ---------- 같은 요청 키·보냄·응답 ----------

    def find_idempotent_result(self, scope: IdempotencyScope, retained_since: datetime) -> IdempotentResult | None:
        """같은 요청 키의 첫 결과를 조회함. 보관 기한이 지난 줄은 없는 것으로 봄."""
        with self.engine.connect() as conn:
            return self._select_idempotent(conn, scope, retained_since)

    def append_delivery(
        self,
        line: DeliveryLine,
        scope: IdempotencyScope,
        request_digest: str,
        result: dict[str, object],
        retained_since: datetime,
    ) -> IdempotentResult | None:
        """보냄 줄과 같은 요청 키 결과를 한 트랜잭션으로 저장함. 같은 키가 먼저 저장돼 있으면 그 결과를 돌려줌."""

        def write(conn: Connection) -> None:
            conn.execute(
                text(
                    "INSERT INTO dlv.delivery_line (delivery_id, record_id, link_id, channel, round, sent_at) "
                    "VALUES (:delivery_id, :record_id, :link_id, :channel, :round, :sent_at)"
                ),
                {
                    "delivery_id": line.delivery_id,
                    "record_id": line.record_id,
                    "link_id": line.link_id,
                    "channel": DeliveryChannel(line.channel).value,
                    "round": DraftKind(line.round).value,
                    "sent_at": line.sent_at,
                },
            )

        return self._append_with_result(write, scope, request_digest, result, retained_since, line.sent_at)

    def append_response(
        self,
        line: ResponseLine,
        scope: IdempotencyScope,
        request_digest: str,
        result: dict[str, object],
        retained_since: datetime,
    ) -> IdempotentResult | None:
        """설계서 6.6: 응답 줄과 같은 요청 키 결과를 한 트랜잭션으로 저장함. 링크 줄을 공유 잠금으로 잡음."""

        def write(conn: Connection) -> None:
            conn.execute(
                text("SELECT link_id FROM dlv.share_link WHERE link_id = :link_id FOR SHARE"), {"link_id": line.link_id}
            )
            conn.execute(
                text(
                    "INSERT INTO dlv.response_line (response_id, link_id, member_id, kind, target_scope, "
                    "target_section, "
                    "target_space_code, target_photo_no, target_addition_id, text, photo_keys, responded_at) "
                    "VALUES (:response_id, :link_id, :member_id, :kind, :scope, :section, :space_code, :photo_no, "
                    ":addition_id, :text, CAST(:photo_keys AS text[]), :responded_at)"
                ),
                {
                    "response_id": line.response_id,
                    "link_id": line.link_id,
                    "member_id": line.member_id,
                    "kind": line.kind.value,
                    "scope": line.target.scope,
                    "section": line.target.section,
                    "space_code": line.target.space_code,
                    "photo_no": line.target.photo_no,
                    "addition_id": line.target.addition_id,
                    "text": line.text,
                    "photo_keys": list(line.photo_keys),
                    "responded_at": line.responded_at,
                },
            )

        return self._append_with_result(write, scope, request_digest, result, retained_since, line.responded_at)

    def _append_with_result(
        self,
        write_line: Any,
        scope: IdempotencyScope,
        request_digest: str,
        result: dict[str, object],
        retained_since: datetime,
        created_at: datetime,
    ) -> IdempotentResult | None:
        """줄 저장과 요청 키 결과 저장을 한 트랜잭션으로 묶음.

        요청 키 충돌이면 둘 다 취소하고 먼저 저장된 결과를 읽어 돌려줌.
        """
        try:
            with self.engine.begin() as conn:
                # 보관 기한이 지난 같은 키 줄은 먼저 지워 새 요청이 기본키에 막히지 않게 함
                conn.execute(
                    text(
                        "DELETE FROM dlv.idempotency_result "
                        "WHERE member_id = :member_id AND operation_id = :operation_id "
                        "AND idem_key = :idem_key AND created_at < :retained_since"
                    ),
                    {
                        "member_id": scope.member_id,
                        "operation_id": scope.operation_id,
                        "idem_key": scope.idem_key,
                        "retained_since": retained_since,
                    },
                )
                write_line(conn)
                conn.execute(
                    text(
                        "INSERT INTO dlv.idempotency_result "
                        "(member_id, operation_id, idem_key, request_digest, result, created_at) "
                        "VALUES (:member_id, :operation_id, :idem_key, :digest, CAST(:result AS jsonb), :created_at)"
                    ),
                    {
                        "member_id": scope.member_id,
                        "operation_id": scope.operation_id,
                        "idem_key": scope.idem_key,
                        "digest": request_digest,
                        "result": json.dumps(result, ensure_ascii=False),
                        "created_at": created_at,
                    },
                )
        except IntegrityError as error:
            if getattr(getattr(error.orig, "diag", None), "constraint_name", None) != _IDEMPOTENCY_PK:
                raise
            with self.engine.connect() as conn:
                existing = self._select_idempotent(conn, scope, retained_since)
            if existing is None:
                raise
            return existing
        except DBAPIError as error:
            if _violation_message(error).startswith(_APPEND_ONLY_MARK):
                logger.error("쌓기만 규칙 위반 시도: %s", _violation_message(error))
                raise DeliveryError(ErrorCode.INTERNAL_ERROR, "잠시 뒤 다시 시도해 주세요") from error
            raise
        return None

    @staticmethod
    def _select_idempotent(
        conn: Connection, scope: IdempotencyScope, retained_since: datetime
    ) -> IdempotentResult | None:
        row = (
            conn.execute(
                text(
                    "SELECT request_digest, result FROM dlv.idempotency_result "
                    "WHERE member_id = :member_id AND operation_id = :operation_id AND idem_key = :idem_key "
                    "AND created_at >= :retained_since"
                ),
                {
                    "member_id": scope.member_id,
                    "operation_id": scope.operation_id,
                    "idem_key": scope.idem_key,
                    "retained_since": retained_since,
                },
            )
            .mappings()
            .first()
        )
        if row is None:
            return None
        stored = row["result"]
        return IdempotentResult(
            str(row["request_digest"]).strip(), stored if isinstance(stored, dict) else json.loads(stored)
        )

    # ---------- 조회 ----------

    def has_responses(self, record_id: str) -> bool:
        """기록의 모든 링크를 통틀어 응답 줄이 있는지 확인함."""
        with self.engine.connect() as conn:
            found = conn.execute(
                text(
                    "SELECT EXISTS (SELECT 1 FROM dlv.response_line r JOIN dlv.share_link l ON l.link_id = r.link_id "
                    "WHERE l.record_id = :record_id)"
                ),
                {"record_id": record_id},
            ).scalar_one()
        return bool(found)

    def find_deliveries(self, record_id: str) -> list[DeliveryLine]:
        """기록의 보냄 줄을 보낸 시각 순으로 조회함."""
        with self.engine.connect() as conn:
            rows = (
                conn.execute(
                    text(
                        "SELECT delivery_id, record_id, link_id, channel, round, sent_at FROM dlv.delivery_line "
                        "WHERE record_id = :record_id ORDER BY sent_at, delivery_id"
                    ),
                    {"record_id": record_id},
                )
                .mappings()
                .all()
            )
        return [
            DeliveryLine(
                str(r["delivery_id"]),
                str(r["record_id"]),
                str(r["link_id"]),
                DeliveryChannel(r["channel"]),
                DraftKind(r["round"]),
                r["sent_at"],
            )
            for r in rows
        ]

    def find_view_summary(self, record_id: str) -> ViewTotals:
        """기록의 열람 합계를 조회함. 링크·계정이 바뀌어도 쌓인 열람을 모두 합침."""
        with self.engine.connect() as conn:
            row = (
                conn.execute(
                    text(
                        "SELECT MIN(v.first_viewed_at) AS first_at, MAX(v.last_viewed_at) AS last_at, "
                        "COALESCE(SUM(v.view_count), 0) AS total "
                        "FROM dlv.view_summary v JOIN dlv.share_link l ON l.link_id = v.link_id "
                        "WHERE l.record_id = :record_id"
                    ),
                    {"record_id": record_id},
                )
                .mappings()
                .one()
            )
        return ViewTotals(row["first_at"], row["last_at"], int(row["total"]))

    def find_responses(self, record_id: str, member_id: str | None = None) -> list[ResponseLine]:
        """기록의 응답 줄을 응답 시각 순으로 조회함. member_id를 주면 그 계정의 줄만 돌려줌."""
        sql = (
            f"SELECT {_RESPONSE_COLUMNS} FROM dlv.response_line r JOIN dlv.share_link l ON l.link_id = r.link_id "
            "WHERE l.record_id = :record_id"
        )
        params: dict[str, Any] = {"record_id": record_id}
        if member_id is not None:
            sql += " AND r.member_id = :member_id"
            params["member_id"] = member_id
        with self.engine.connect() as conn:
            rows = conn.execute(text(sql + " ORDER BY r.responded_at, r.response_id"), params).mappings().all()
        return [_response_from_row(row) for row in rows]

    def find_other_account_attempts(self, record_id: str) -> list[datetime]:
        """다른 계정 시도 시각을 조회함."""
        with self.engine.connect() as conn:
            rows = conn.execute(
                text(
                    "SELECT s.occurred_at FROM dlv.access_step_line s JOIN dlv.share_link l ON l.link_id = s.link_id "
                    "WHERE l.record_id = :record_id AND s.step = 'OTHER_ACCOUNT_ATTEMPT' ORDER BY s.occurred_at"
                ),
                {"record_id": record_id},
            ).all()
        return [row[0] for row in rows]
