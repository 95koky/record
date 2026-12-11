"""실제 PostgreSQL 저장소 시험(REC_DB_DSN, DB_ADMIN_DSN 필요, 없으면 건너뜀).

시험이 만든 회원·기록은 관리자 계정으로 정리함(트리거를 거치지 않게 세션 복제 역할 사용).
"""

import os
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import date, datetime

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.application.models import ErrorCode, IdempotencyScope, RecordError
from app.domain.capture_rules import MAX_PHOTOS_PER_SPACE, REQUIRED_SPACES
from app.domain.models import (
    KST,
    Addition,
    HashMatch,
    Member,
    Photo,
    Record,
    RecordPhase,
    ShotType,
    SpaceCode,
    SpaceStatus,
)
from app.infrastructure.database import create_engine_from_dsn
from app.infrastructure.sql_member_repository import SqlMemberRepository
from app.infrastructure.sql_record_repository import SqlRecordRepository

pytestmark = pytest.mark.skipif(
    not (os.getenv("REC_DB_DSN") and os.getenv("DB_ADMIN_DSN")), reason="REC_DB_DSN·DB_ADMIN_DSN 없음"
)
NOW = datetime(2026, 12, 11, 10, 0, tzinfo=KST)


@pytest.fixture(scope="module")
def engine():
    """rec_app 계정 엔진."""
    engine = create_engine_from_dsn(os.environ["REC_DB_DSN"])
    yield engine
    engine.dispose()


@pytest.fixture
def repos(engine):
    """회원·기록 저장소와 정리용 회원 번호 목록."""
    created: list[str] = []
    yield SqlMemberRepository(engine), SqlRecordRepository(engine), created
    admin = create_engine_from_dsn(os.environ["DB_ADMIN_DSN"])
    with admin.begin() as conn:
        conn.execute(text("SET session_replication_role = replica"))
        for member_id in created:
            conn.execute(text("DELETE FROM rec.idempotency_result WHERE member_id = :m"), {"m": member_id})
            rec_ids = [
                r[0]
                for r in conn.execute(
                    text("SELECT record_id FROM rec.record WHERE owner_member_id = :m"), {"m": member_id}
                )
            ]
            for rid in rec_ids:
                for table in ("photo", "confirmation", "addition", "space_entry"):
                    conn.execute(text(f"DELETE FROM rec.{table} WHERE record_id = :r"), {"r": rid})
            conn.execute(text("DELETE FROM rec.record WHERE owner_member_id = :m"), {"m": member_id})
            conn.execute(text("DELETE FROM rec.member WHERE member_id = :m"), {"m": member_id})
    admin.dispose()


def _member(members: SqlMemberRepository, created: list[str]) -> Member:
    member = members.create(Member(str(uuid.uuid4()), f"test-{uuid.uuid4()}", NOW, "v-test", NOW))
    created.append(member.member_id)
    return member


def _record(records: SqlRecordRepository, owner: str) -> Record:
    return records.create_record(Record(str(uuid.uuid4()), owner, "서울", "101호", date(2026, 12, 10), None, (), NOW))


def _photo(
    record_id: str,
    space: SpaceCode = SpaceCode.ROOM,
    phase: RecordPhase = RecordPhase.MOVE_IN,
    photo_no: str | None = None,
    match: HashMatch = HashMatch.MATCH,
) -> Photo:
    key = uuid.uuid4().hex
    return Photo(
        photo_no or str(uuid.uuid4()),
        1,
        record_id,
        phase,
        space,
        SpaceStatus.NO_DEFECT,
        ShotType.WIDE,
        f"o/{key}",
        f"t/{key}",
        NOW,
        None,
        "a" * 64,
        "a" * 64,
        match,
    )


def test_member_create_is_idempotent_per_kakao_account(repos):
    """같은 계정 번호로 두 번 만들면 먼저 저장된 회원을 돌려줌."""
    members, _records, created = repos
    first = _member(members, created)
    second = members.create(Member(str(uuid.uuid4()), first.kakao_account_no, NOW, "other", NOW))
    assert second.member_id == first.member_id
    assert members.find_by_kakao_account(first.kakao_account_no).policy_version == "v-test"
    assert members.find_by_kakao_account("none-" + uuid.uuid4().hex) is None


def test_photo_attempts_duplicate_and_limit(repos):
    """불일치 뒤 일치로 시도 번호가 늘고, 일치 뒤 같은 번호는 중복, 6번째 일치 사진은 거절됨."""
    members, records, created = repos
    record = _record(records, _member(members, created).member_id)
    no = str(uuid.uuid4())
    bad, dup = records.save_photo(_photo(record.record_id, photo_no=no, match=HashMatch.MISMATCH), 5)
    assert (bad.attempt_no, dup) == (1, False)
    good, dup = records.save_photo(_photo(record.record_id, photo_no=no), 5)
    assert (good.attempt_no, dup) == (2, False)
    again, dup = records.save_photo(_photo(record.record_id, photo_no=no), 5)
    assert dup is True and again.attempt_no == 2
    for _ in range(MAX_PHOTOS_PER_SPACE - 1):
        records.save_photo(_photo(record.record_id), 5)
    with pytest.raises(RecordError) as caught:
        records.save_photo(_photo(record.record_id), 5)
    assert caught.value.code is ErrorCode.SPACE_PHOTO_LIMIT_EXCEEDED
    assert records.find_space_entries(record.record_id)[0].space_code is SpaceCode.ROOM
    assert records.find_photo(no).attempt_no == 2
    other = _record(records, record.owner_member_id)
    with pytest.raises(RecordError) as caught:
        records.save_photo(_photo(other.record_id, photo_no=no), 5)
    assert caught.value.code is ErrorCode.FORBIDDEN_NOT_OWNER


def test_concurrent_uploads_never_exceed_limit(repos):
    """같은 공간에 동시에 올려도 기록 행 잠금 덕에 5장을 넘지 않음."""
    members, records, created = repos
    record = _record(records, _member(members, created).member_id)
    barrier = threading.Barrier(8)

    def attempt(_: int) -> str:
        barrier.wait()
        try:
            records.save_photo(_photo(record.record_id), 5)
            return "ok"
        except RecordError as error:
            return error.code.value

    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(attempt, range(8)))
    assert results.count("ok") == 5
    assert results.count("SPACE_PHOTO_LIMIT_EXCEEDED") == 3


def _fill(records: SqlRecordRepository, record_id: str, phase: RecordPhase = RecordPhase.MOVE_IN) -> None:
    for space in REQUIRED_SPACES:
        records.save_photo(_photo(record_id, space, phase), 5)


def test_confirm_locks_and_triggers_reject_changes(repos):
    """확정하면 사진·공간이 잠기고, 잠긴 뒤 저장소 규칙(트리거)이 변경을 RECORD_LOCKED로 거절함."""
    members, records, created = repos
    member = _member(members, created)
    record = _record(records, member.member_id)
    _fill(records, record.record_id)
    scope = IdempotencyScope(member.member_id, "confirmRecord", str(uuid.uuid4()))
    confirmation = records.confirm_atomically(
        record.record_id, RecordPhase.MOVE_IN, scope, "d" * 64, NOW, REQUIRED_SPACES
    )
    assert confirmation is not None and confirmation.locked_photo_count == 4
    assert records.find_record(record.record_id).move_in_confirmed_at == NOW
    stored = records.find_confirmation(record.record_id, RecordPhase.MOVE_IN)
    assert stored.confirmed_at == NOW and len(stored.photo_hashes) == 4
    assert records.find_idempotent_result(scope).request_digest == "d" * 64
    with pytest.raises(RecordError) as caught:
        records.save_photo(_photo(record.record_id), 5)
    assert caught.value.code is ErrorCode.RECORD_LOCKED
    with pytest.raises(RecordError) as caught:
        records.save_space_status(record.record_id, RecordPhase.MOVE_IN, SpaceCode.BALCONY, SpaceStatus.NO_DEFECT, NOW)
    assert caught.value.code is ErrorCode.RECORD_LOCKED
    locked_no = records.find_photos(record.record_id)[0].photo_no
    with pytest.raises(RecordError):
        records.mark_photo_deleted(locked_no, NOW)
    with pytest.raises(RecordError):
        records.save_photo_detail(locked_no, None, "x", NOW)
    again = records.confirm_atomically(
        record.record_id,
        RecordPhase.MOVE_IN,
        IdempotencyScope(member.member_id, "confirmRecord", str(uuid.uuid4())),
        "e" * 64,
        NOW,
        REQUIRED_SPACES,
    )
    assert again is None


def test_blank_address_detail_is_stored_as_empty_string(repos):
    """BE-INT-01: 동·호수가 빈 문자열인 기록도 저장·조회됨(NOT NULL이지만 빈 값은 허용)."""
    members, records, created = repos
    owner = _member(members, created).member_id
    record = records.create_record(Record(str(uuid.uuid4()), owner, "서울", "", date(2026, 12, 10), None, (), NOW))
    assert records.find_record(record.record_id).address_detail == ""


def test_confirm_recheck_needs_wide_and_close_photo_for_defect_space(repos):
    """BE-INT-03: 잠금 안 재검사도 같은 채움 기준을 씀. 흠 있음 + 전체 사진만이면 되돌리고, 가까이를 더하면 확정됨."""
    members, records, created = repos
    member = _member(members, created)
    record = _record(records, member.member_id)
    for space in REQUIRED_SPACES[1:]:
        records.save_photo(_photo(record.record_id, space), 5)
    wide_only = replace(_photo(record.record_id, SpaceCode.ENTRANCE), space_status=SpaceStatus.DEFECT)
    records.save_photo(wide_only, 5)
    scope = IdempotencyScope(member.member_id, "confirmRecord", str(uuid.uuid4()))
    with pytest.raises(RecordError) as caught:
        records.confirm_atomically(record.record_id, RecordPhase.MOVE_IN, scope, "d" * 64, NOW, REQUIRED_SPACES)
    assert caught.value.code is ErrorCode.CONFIRM_REQUIREMENTS_UNMET
    assert records.find_record(record.record_id).move_in_confirmed_at is None
    close = replace(
        _photo(record.record_id, SpaceCode.ENTRANCE), space_status=SpaceStatus.DEFECT, shot_type=ShotType.CLOSE
    )
    records.save_photo(close, 5)
    confirmation = records.confirm_atomically(
        record.record_id, RecordPhase.MOVE_IN, scope, "d" * 64, NOW, REQUIRED_SPACES
    )
    assert confirmation is not None and confirmation.locked_photo_count == 5


def test_direct_sql_update_of_locked_photo_is_rejected_by_trigger(repos, engine):
    """서비스를 거치지 않은 직접 UPDATE도 잠긴 사진이면 DB가 거절함."""
    members, records, created = repos
    member = _member(members, created)
    record = _record(records, member.member_id)
    _fill(records, record.record_id)
    scope = IdempotencyScope(member.member_id, "confirmRecord", str(uuid.uuid4()))
    records.confirm_atomically(record.record_id, RecordPhase.MOVE_IN, scope, "d" * 64, NOW, REQUIRED_SPACES)
    with pytest.raises(DBAPIError) as caught, engine.begin() as conn:
        conn.execute(text("UPDATE rec.photo SET text = 'x' WHERE record_id = :r"), {"r": record.record_id})
    assert "RECORD_LOCKED" in str(caught.value.orig)


def test_confirm_rechecks_requirements_inside_lock(repos):
    """필수 공간이 모자라면 확정 안에서 422로 되돌리고 아무것도 잠그지 않음."""
    members, records, created = repos
    member = _member(members, created)
    record = _record(records, member.member_id)
    records.save_photo(_photo(record.record_id, SpaceCode.ENTRANCE), 5)
    scope = IdempotencyScope(member.member_id, "confirmRecord", str(uuid.uuid4()))
    with pytest.raises(RecordError) as caught:
        records.confirm_atomically(record.record_id, RecordPhase.MOVE_IN, scope, "d" * 64, NOW, REQUIRED_SPACES)
    assert caught.value.code is ErrorCode.CONFIRM_REQUIREMENTS_UNMET
    assert set(caught.value.details["spacesToReupload"]) == {"ROOM", "KITCHEN", "BATHROOM"}
    assert records.find_record(record.record_id).move_in_confirmed_at is None
    assert records.find_idempotent_result(scope) is None
    assert all(not p.locked for p in records.find_photos(record.record_id))


def test_concurrent_confirm_has_one_winner(repos):
    """동시 확정은 한 요청만 성공하고 나머지는 None임. 확정 줄은 1건."""
    members, records, created = repos
    member = _member(members, created)
    record = _record(records, member.member_id)
    _fill(records, record.record_id)
    barrier = threading.Barrier(5)

    def attempt(_: int):
        barrier.wait()
        scope = IdempotencyScope(member.member_id, "confirmRecord", str(uuid.uuid4()))
        return records.confirm_atomically(record.record_id, RecordPhase.MOVE_IN, scope, "d" * 64, NOW, REQUIRED_SPACES)

    with ThreadPoolExecutor(5) as pool:
        results = list(pool.map(attempt, range(5)))
    assert sum(r is not None for r in results) == 1
    assert records.find_confirmation(record.record_id, RecordPhase.MOVE_IN).locked_photo_count == 4


def test_addition_register_and_unique_match_index(repos, engine):
    """추가 기록은 사진을 묶고 잠금, 이미 묶인 사진은 None임. 같은 사진 번호의 일치 줄은 DB도 1개만 허용함."""
    members, records, created = repos
    member = _member(members, created)
    record = _record(records, member.member_id)
    saved, _ = records.save_photo(_photo(record.record_id, SpaceCode.WINDOW, RecordPhase.ADDITION), 5)
    addition = Addition(str(uuid.uuid4()), record.record_id, 2, NOW, None, "얼룩", None)
    scope = IdempotencyScope(member.member_id, "registerAddition", str(uuid.uuid4()))
    done = records.register_addition_atomically(addition, [saved.photo_no], scope, "f" * 64)
    assert done is not None
    assert records.find_photo(saved.photo_no).locked is True
    assert records.find_additions(record.record_id)[0].text == "얼룩"
    retry_scope = IdempotencyScope(member.member_id, "registerAddition", str(uuid.uuid4()))
    second = Addition(str(uuid.uuid4()), record.record_id, 2, NOW, None, None, None)
    assert records.register_addition_atomically(second, [saved.photo_no], retry_scope, "f" * 64) is None
    assert len(records.find_additions(record.record_id)) == 1
    with pytest.raises(DBAPIError), engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO rec.photo (photo_no, attempt_no, record_id, phase, space_code, space_status, shot_type, "
                "original_key, thumbnail_key, received_at, client_hash, server_hash, hash_match) SELECT photo_no, 9, "
                "record_id, phase, space_code, space_status, shot_type, 'o', 't', received_at, client_hash, "
                "server_hash, 'MATCH' FROM rec.photo WHERE photo_no = :n"
            ),
            {"n": saved.photo_no},
        )


def test_update_move_out_ping_and_owner_listing(repos):
    """퇴거 예정일 변경은 확정과 무관하게 저장되고, 주인별 목록은 최신순이며, ping은 참임."""
    members, records, created = repos
    member = _member(members, created)
    first = _record(records, member.member_id)
    updated = records.update_move_out(
        first.record_id, date(2028, 5, 15), [date(2028, 4, 15), date(2028, 5, 1), date(2028, 5, 15)]
    )
    assert updated.move_out_alert_dates == (date(2028, 4, 15), date(2028, 5, 1), date(2028, 5, 15))
    assert records.find_records_by_owner(member.member_id)[0].record_id == first.record_id
    assert records.ping() is True
