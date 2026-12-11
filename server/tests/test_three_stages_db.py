"""통합 시험 3단계를 실제 PostgreSQL 위에서 실행함: 기록 단독 → 전달확인 단독 → 조립.

시험 데이터는 `python3 test-data/load.py`로 적재한 시드(docs/develop/test-data.md)를 씀.
대부분은 읽기이거나 이미 있는 값을 되돌려 주는 쓰기임. `mutates_seed` 표시가 붙은 시험은 링크 접속·열람 기록을 더 쌓음
(실행 뒤 `python3 test-data/load.py`로 다시 적재하면 시드 기대값으로 돌아감).
"""

import pytest
from conftest import LINK_CONFIRMED, RECORD_CONFIRMED, RECORD_DRAFT
from fastapi.testclient import TestClient

from server import compose
from server.service_loader import DELIVERY_ALIAS, DELIVERY_DIR, RECORD_ALIAS, RECORD_DIR, import_service_module
from server.settings import ServerSettings

pytestmark = pytest.mark.db


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def record_alone(db_env):
    """1단계: 기록 서비스만 단독 앱으로 올림(전달확인 서비스는 없음)."""
    api = import_service_module(RECORD_ALIAS, RECORD_DIR, "presentation.api")
    return TestClient(api.create_app())


@pytest.fixture
def delivery_alone(db_env):
    """2단계: 전달확인 서비스만 단독 앱으로 올림. 기록 읽기 함수가 없음."""
    api = import_service_module(DELIVERY_ALIAS, DELIVERY_DIR, "presentation.api")
    return TestClient(api.create_app())


@pytest.fixture
def server(db_env):
    """3단계: 서버 1개로 조립한 앱."""
    return TestClient(compose.create_app(ServerSettings(cors_allowed_origins="https://localhost")))


# ---------- 1단계: 기록 서비스 단독 ----------


def test_stage1_record_lists_my_records(record_alone, token_for):
    reply = record_alone.get("/api/me/records", headers=bearer(token_for("tenant-confirmed")))
    assert reply.status_code == 200
    records = reply.json()["records"]
    assert [r["recordId"] for r in records] == [RECORD_CONFIRMED]
    assert records[0]["moveInConfirmedAt"]


def test_stage1_record_hides_other_members_data(record_alone, token_for):
    reply = record_alone.get(f"/api/records/{RECORD_CONFIRMED}/progress", headers=bearer(token_for("tenant-other")))
    assert reply.status_code == 403
    assert reply.json()["code"] == "FORBIDDEN_NOT_OWNER"


def test_stage1_record_has_no_delivery_routes(record_alone, token_for):
    reply = record_alone.post(
        f"/api/records/{RECORD_CONFIRMED}/share-link",
        headers=bearer(token_for("tenant-confirmed")),
        json={"draftKind": "FIRST"},
    )
    assert reply.status_code == 404


# ---------- 2단계: 전달확인 서비스 단독 ----------


def test_stage2_delivery_alone_works_against_its_own_tables(delivery_alone):
    """기록 읽기 함수가 필요 없는 일(기동 확인, 로그인 검사, 없는 링크 거절)은 단독으로도 됨."""
    assert delivery_alone.get("/health").json() == {"status": "UP"}
    assert delivery_alone.get("/api/records/" + RECORD_CONFIRMED + "/landlord-status").status_code == 401
    assert delivery_alone.get("/api/links/" + "x" * 40).status_code == 404


def test_stage2_delivery_alone_reports_503_where_a_record_read_is_needed(delivery_alone, token_for):
    """읽기 함수 없이 기록을 읽어야 하는 창구는 503 DEPENDENCY_UNAVAILABLE임(조립 뒤에는 3단계에서 정상)."""
    assert delivery_alone.get(f"/api/links/{LINK_CONFIRMED}").status_code == 503
    reply = delivery_alone.post(
        f"/api/records/{RECORD_CONFIRMED}/share-link",
        headers=bearer(token_for("tenant-confirmed")),
        json={"draftKind": "FIRST"},
    )
    assert reply.status_code == 503
    assert reply.json()["code"] == "DEPENDENCY_UNAVAILABLE"


# ---------- 3단계: 조립 ----------


def test_stage3_share_link_uses_the_real_record_read_adapter(server, token_for):
    """확정 기록 링크 만들기: 전달확인이 기록 서비스의 읽기 함수로 기록 주인·확정 여부를 읽고 기존 링크를 돌려줌."""
    reply = server.post(
        f"/api/records/{RECORD_CONFIRMED}/share-link",
        headers=bearer(token_for("tenant-confirmed")),
        json={"draftKind": "FIRST"},
    )
    assert reply.status_code == 200
    body = reply.json()
    assert body["linkUrl"].endswith(LINK_CONFIRMED)
    assert body["messageDraft"]["text"]


def test_stage3_share_link_refuses_non_owner_and_unconfirmed(server, token_for):
    other = server.post(
        f"/api/records/{RECORD_CONFIRMED}/share-link",
        headers=bearer(token_for("tenant-other")),
        json={"draftKind": "FIRST"},
    )
    assert other.status_code == 403
    draft = server.post(
        f"/api/records/{RECORD_DRAFT}/share-link",
        headers=bearer(token_for("tenant-draft")),
        json={"draftKind": "FIRST"},
    )
    assert draft.status_code == 409
    assert draft.json()["code"] == "RECORD_NOT_CONFIRMED"


def test_stage3_owner_sees_landlord_status_and_preview(server, token_for):
    headers = bearer(token_for("tenant-confirmed"))
    status = server.get(f"/api/records/{RECORD_CONFIRMED}/landlord-status", headers=headers)
    assert status.status_code == 200
    assert status.json()["recordId"] == RECORD_CONFIRMED
    assert status.json()["stage"] != "NOT_SENT"
    preview = server.get(f"/api/records/{RECORD_CONFIRMED}/landlord-preview", headers=headers)
    assert preview.status_code == 200
    body = preview.json()
    assert body["mode"] == "OWNER_PREVIEW" and body["respondEnabled"] is False
    assert body["firstRecord"] and body["firstRecord"][0]["photos"][0]["thumbnail"]["url"]


def test_stage3_landlord_status_hidden_from_other_member(server, token_for):
    reply = server.get(f"/api/records/{RECORD_CONFIRMED}/landlord-status", headers=bearer(token_for("tenant-other")))
    assert reply.status_code == 403


@pytest.mark.mutates_seed
def test_stage3_landlord_views_record_through_link(server, token_for):
    """열람: 묶인 임대인은 확정 기록을 보고 다른 계정은 403임. 열람 기록이 늘어난 것을 임차인 쪽 상태에서 확인함."""
    before = server.get(
        f"/api/records/{RECORD_CONFIRMED}/landlord-status", headers=bearer(token_for("tenant-confirmed"))
    ).json()
    viewed = server.post(f"/api/links/{LINK_CONFIRMED}/views", headers=bearer(token_for("landlord-a")))
    assert viewed.status_code == 200
    view = viewed.json()
    assert view["mode"] == "LANDLORD" and view["respondEnabled"] is True
    assert view["firstRecord"]

    foreign = server.post(f"/api/links/{LINK_CONFIRMED}/views", headers=bearer(token_for("landlord-b")))
    assert foreign.status_code == 403
    assert foreign.json()["code"] == "LINK_BOUND_TO_OTHER_ACCOUNT"

    after = server.get(
        f"/api/records/{RECORD_CONFIRMED}/landlord-status", headers=bearer(token_for("tenant-confirmed"))
    ).json()
    assert after["viewCount"] == before["viewCount"] + 1
    assert len(after["otherAccountAttempts"]) == len(before["otherAccountAttempts"]) + 1


@pytest.mark.mutates_seed
def test_stage3_link_landing_reads_the_record_now(server):
    """단독에서는 503이던 링크 열기가 조립 뒤에는 정상: 가려진 주소와 안내 문구를 돌려줌."""
    reply = server.get(f"/api/links/{LINK_CONFIRMED}")
    assert reply.status_code == 200
    assert reply.json()["maskedAddress"].count("***") == 2


def test_stage3_unknown_link_and_login_required(server):
    assert server.get("/api/links/" + "x" * 40).status_code == 404
    assert server.post(f"/api/links/{LINK_CONFIRMED}/views").status_code == 401
