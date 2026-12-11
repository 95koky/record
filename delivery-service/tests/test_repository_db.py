"""저장소 통합 시험. 실제 PostgreSQL에 dlv_app 계정으로 연결함(쌓기만 규칙이라 매번 새 번호를 씀)."""

import os
import threading
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError, IntegrityError

from app.application.models import IdempotencyScope
from app.domain.models import (
    AccessStep,
    DeliveryChannel,
    DeliveryLine,
    DraftKind,
    ResponseKind,
    ResponseLine,
    ResponseTargetValue,
    ShareLink,
)
from app.infrastructure.database import to_psycopg_url
from app.infrastructure.sql_delivery_repository import SqlDeliveryRepository
from tests.fakes import NOW

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not os.environ.get("DLV_DB_DSN"), reason="DLV_DB_DSN이 없어 실제 DB 시험을 건너뜀"),
]


@pytest.fixture(scope="module")
def engine():
    engine = create_engine(to_psycopg_url(os.environ["DLV_DB_DSN"]), pool_size=8)
    yield engine
    engine.dispose()


@pytest.fixture
def repo(engine) -> SqlDeliveryRepository:
    return SqlDeliveryRepository(engine)


def uid() -> str:
    return str(uuid.uuid4())


def new_link(record_id: str | None = None) -> ShareLink:
    return ShareLink(uid(), record_id or uid(), uuid.uuid4().hex + uuid.uuid4().hex, NOW)


def message_head(error: DBAPIError) -> str:
    return error.orig.diag.message_primary


def response_line(link: ShareLink, member: str, kind: ResponseKind = ResponseKind.ACKNOWLEDGED) -> ResponseLine:
    return ResponseLine(uid(), link.link_id, member, kind, ResponseTargetValue("ALL"), None, (), NOW)


def scope(member: str, op: str = "submitLandlordResponse") -> IdempotencyScope:
    return IdempotencyScope(member, op, uid())


def test_링크는_기록당_사용_중_1개만_저장되고_먼저_저장된_링크를_돌려줌(repo: SqlDeliveryRepository):
    first = new_link()
    saved = repo.save_link_if_absent(first)
    again = repo.save_link_if_absent(new_link(first.record_id))
    assert saved.link_id == first.link_id and again.link_id == first.link_id
    assert repo.find_active_link_by_record(first.record_id).token == first.token
    assert repo.find_link_by_token(first.token).record_id == first.record_id


def test_사용_중_링크_유일_인덱스는_두번째_사용_중_링크를_거절(repo: SqlDeliveryRepository, engine):
    link = repo.save_link_if_absent(new_link())
    with pytest.raises(IntegrityError) as info, engine.begin() as conn:
        conn.execute(
            text("INSERT INTO dlv.share_link (link_id, record_id, token, created_at) VALUES (:a, :b, :c, :d)"),
            {"a": uid(), "b": link.record_id, "c": uuid.uuid4().hex * 2, "d": NOW},
        )
    assert info.value.orig.diag.constraint_name == "uq_share_link_active"


def test_동시에_처음_여는_두_계정_중_1개만_묶임(repo: SqlDeliveryRepository):
    link = repo.save_link_if_absent(new_link())
    members = [uid(), uid()]
    barrier = threading.Barrier(2)
    results: dict[str, bool] = {}

    def attempt(member: str) -> None:
        barrier.wait()
        results[member] = repo.bind_viewer_if_unbound(link.link_id, member, NOW)

    threads = [threading.Thread(target=attempt, args=(m,)) for m in members]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(results.values()) == [False, True]
    winner = next(m for m, won in results.items() if won)
    assert repo.find_link_by_token(link.token).bound_member_id == winner


def test_응답_뒤에는_링크_폐기와_계정_풀기를_트리거가_거절(repo: SqlDeliveryRepository, engine):
    link = repo.save_link_if_absent(new_link())
    member = uid()
    assert repo.bind_viewer_if_unbound(link.link_id, member, NOW)
    line = response_line(link, member)
    assert repo.append_response(line, scope(member), "a" * 64, {"ok": True}, NOW - timedelta(hours=24)) is None
    assert repo.has_responses(link.record_id)
    assert repo.unbind_viewer_if_no_response(link.link_id) is False
    assert repo.reissue_link_atomically(link.record_id, new_link(link.record_id), NOW) is None
    assert repo.find_active_link_by_record(link.record_id).link_id == link.link_id  # 취소되어 그대로임
    with pytest.raises(DBAPIError) as info, engine.begin() as conn:
        conn.execute(text("UPDATE dlv.share_link SET revoked_at = now() WHERE link_id = :id"), {"id": link.link_id})
    assert message_head(info.value).startswith("LANDLORD_ALREADY_RESPONDED:")


def test_응답_전에는_새_링크_만들기와_계정_풀기가_됨(repo: SqlDeliveryRepository):
    link = repo.save_link_if_absent(new_link())
    repo.bind_viewer_if_unbound(link.link_id, uid(), NOW)
    assert repo.unbind_viewer_if_no_response(link.link_id) is True
    assert repo.find_link_by_token(link.token).bound_member_id is None
    fresh = new_link(link.record_id)
    assert repo.reissue_link_atomically(link.record_id, fresh, NOW).token == fresh.token
    assert repo.find_link_by_token(link.token).revoked_at is not None
    assert repo.find_active_link_by_record(link.record_id).link_id == fresh.link_id


def test_쌓기만_표는_앱_계정에_고치기_지우기_권한이_없음(repo: SqlDeliveryRepository, engine):
    link = repo.save_link_if_absent(new_link())
    repo.append_access_step(link.link_id, AccessStep.LINK_OPENED, None, NOW)
    for sql in (
        "UPDATE dlv.access_step_line SET step = 'LOGIN_FAILED' WHERE link_id = :id",
        "DELETE FROM dlv.access_step_line WHERE link_id = :id",
    ):
        with pytest.raises(DBAPIError) as info, engine.begin() as conn:
            conn.execute(text(sql), {"id": link.link_id})
        assert message_head(info.value).startswith("permission denied")


@pytest.mark.skipif(not os.environ.get("DB_ADMIN_DSN"), reason="DB_ADMIN_DSN이 없어 트리거 단독 시험을 건너뜀")
def test_쌓기만_트리거는_표_주인_계정으로도_고치기_지우기를_거절(repo: SqlDeliveryRepository):
    link = repo.save_link_if_absent(new_link())
    repo.append_access_step(link.link_id, AccessStep.LINK_OPENED, None, NOW)
    admin = create_engine(to_psycopg_url(os.environ["DB_ADMIN_DSN"]))
    try:
        for sql in (
            "UPDATE dlv.access_step_line SET step = 'LOGIN_FAILED' WHERE link_id = :id",
            "DELETE FROM dlv.access_step_line WHERE link_id = :id",
        ):
            with pytest.raises(DBAPIError) as info, admin.begin() as conn:
                conn.execute(text(sql), {"id": link.link_id})
            assert message_head(info.value).startswith("APPEND_ONLY:")
    finally:
        admin.dispose()


def test_같은_요청_키는_첫_결과를_돌려주고_줄을_더_쌓지_않음(repo: SqlDeliveryRepository):
    link = repo.save_link_if_absent(new_link())
    member = uid()
    key = scope(member, "recordDelivery")
    line = DeliveryLine(uid(), link.record_id, link.link_id, DeliveryChannel.SMS, DraftKind.FIRST, NOW)
    retained = NOW - timedelta(hours=24)
    assert repo.append_delivery(line, key, "b" * 64, {"n": 1}, retained) is None
    second = DeliveryLine(uid(), link.record_id, link.link_id, DeliveryChannel.SMS, DraftKind.FIRST, NOW)
    existing = repo.append_delivery(second, key, "b" * 64, {"n": 2}, retained)
    assert existing is not None and existing.result == {"n": 1} and existing.request_digest == "b" * 64
    assert [d.delivery_id for d in repo.find_deliveries(link.record_id)] == [line.delivery_id]
    assert repo.find_idempotent_result(key, retained).result == {"n": 1}


def test_동시에_같은_키로_보내도_500없이_1줄만_쌓임(repo: SqlDeliveryRepository):
    link = repo.save_link_if_absent(new_link())
    key = scope(uid(), "recordDelivery")
    barrier = threading.Barrier(4)
    outcomes: list[object] = []

    def attempt() -> None:
        line = DeliveryLine(uid(), link.record_id, link.link_id, DeliveryChannel.OTHER, DraftKind.FIRST, NOW)
        barrier.wait()
        outcomes.append(repo.append_delivery(line, key, "c" * 64, {"n": 1}, NOW - timedelta(hours=24)))

    threads = [threading.Thread(target=attempt) for _ in range(4)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sum(o is None for o in outcomes) == 1 and len(outcomes) == 4
    assert len(repo.find_deliveries(link.record_id)) == 1


def test_보관_기한이_지난_요청_키는_지우고_새로_저장(repo: SqlDeliveryRepository):
    link = repo.save_link_if_absent(new_link())
    key = scope(uid(), "recordDelivery")
    old = DeliveryLine(
        uid(), link.record_id, link.link_id, DeliveryChannel.SMS, DraftKind.FIRST, NOW - timedelta(days=3)
    )
    assert repo.append_delivery(old, key, "d" * 64, {"n": 1}, NOW - timedelta(days=5)) is None
    assert repo.find_idempotent_result(key, NOW - timedelta(hours=24)) is None
    fresh = DeliveryLine(uid(), link.record_id, link.link_id, DeliveryChannel.SMS, DraftKind.FIRST, NOW)
    assert repo.append_delivery(fresh, key, "e" * 64, {"n": 2}, NOW - timedelta(hours=24)) is None
    assert repo.find_idempotent_result(key, NOW - timedelta(hours=24)).result == {"n": 2}


def test_열람_합계는_링크와_계정이_바뀌어도_합쳐짐(repo: SqlDeliveryRepository):
    link = repo.save_link_if_absent(new_link())
    a, b = uid(), uid()
    repo.upsert_view(link.link_id, a, NOW)
    repo.upsert_view(link.link_id, a, NOW + timedelta(hours=1))
    fresh = new_link(link.record_id)
    repo.reissue_link_atomically(link.record_id, fresh, NOW + timedelta(hours=2))
    repo.upsert_view(fresh.link_id, b, NOW + timedelta(hours=3))
    totals = repo.find_view_summary(link.record_id)
    assert (
        totals.view_count == 3 and totals.first_viewed_at == NOW and totals.last_viewed_at == NOW + timedelta(hours=3)
    )


def test_다른_계정_시도_시각과_응답_조회(repo: SqlDeliveryRepository):
    link = repo.save_link_if_absent(new_link())
    member, stranger = uid(), uid()
    repo.append_access_step(link.link_id, AccessStep.OTHER_ACCOUNT_ATTEMPT, stranger, NOW)
    assert repo.find_other_account_attempts(link.record_id) == [NOW]
    objection = ResponseLine(
        uid(),
        link.link_id,
        member,
        ResponseKind.OBJECTION,
        ResponseTargetValue("ITEM", "FIRST", "ROOM", uid()),
        "벽지 얼룩 아니에요",
        (f"dlv/{link.link_id}/a.jpg",),
        NOW,
    )
    repo.append_response(objection, scope(member), "f" * 64, {"x": 1}, NOW - timedelta(hours=24))
    loaded = repo.find_responses(link.record_id, member)
    assert loaded == [objection] and repo.find_responses(link.record_id, stranger) == []


def test_새_링크_동시_만들기는_충돌_없이_차례로_처리되고_사용_중_링크는_1개(repo: SqlDeliveryRepository, engine):
    """같은 기록에 새 링크를 15개 스레드가 동시에 만들어도 예외 없이 모두 성공하고 사용 중 링크는 1개임(D-03)."""
    record_id = uid()
    repo.save_link_if_absent(new_link(record_id))
    errors: list[Exception] = []
    results: list[str] = []
    barrier = threading.Barrier(15)

    def reissue() -> None:
        barrier.wait()
        try:
            saved = repo.reissue_link_atomically(record_id, new_link(record_id), NOW)
            results.append(saved.token if saved else "none")
        except Exception as error:  # noqa: BLE001 - 어떤 예외든 실패로 센다
            errors.append(error)

    threads = [threading.Thread(target=reissue) for _ in range(15)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert errors == []
    assert len(results) == 15 and "none" not in results
    with engine.connect() as conn:
        active = conn.execute(
            text("SELECT count(*) FROM dlv.share_link WHERE record_id = :r AND revoked_at IS NULL"), {"r": record_id}
        ).scalar_one()
        total = conn.execute(
            text("SELECT count(*) FROM dlv.share_link WHERE record_id = :r"), {"r": record_id}
        ).scalar_one()
    assert active == 1 and total == 16
