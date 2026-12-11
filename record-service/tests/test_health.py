"""상태 확인과 CORS 시험."""

from fastapi.testclient import TestClient

from app.application.models import ApiConfig
from app.presentation.api import create_app
from tests.conftest import World


def test_health_up_matches_contract(world: World):
    """둘 다 닿으면 200과 계약 모양(status, checks, checkedAt)임. /api/health와 /health가 같음."""
    for path in ("/api/health", "/health"):
        r = world.client.get(path)
        assert r.status_code == 200
        body = r.json()
        assert body["status"] == "UP"
        assert body["checks"] == {"database": "UP", "photoStore": "UP"}
        assert body["checkedAt"].endswith("+09:00")


def test_health_down_returns_503_with_failed_item(world: World):
    """사진 저장소가 닿지 않으면 503이고 실패 항목이 보임. DB 실패도 같음."""
    world.storage.up = False
    r = world.client.get("/api/health")
    assert r.status_code == 503
    assert r.json()["status"] == "DOWN"
    assert r.json()["checks"] == {"database": "UP", "photoStore": "DOWN"}
    world.storage.up, world.records.up = True, False
    assert world.client.get("/api/health").json()["checks"]["database"] == "DOWN"


def test_cors_allows_only_configured_origin(world: World):
    """설정된 Origin만 CORS 허용 헤더를 받음."""
    app = create_app(world.services, ApiConfig(cors_allowed_origins=["https://localhost"]))
    client = TestClient(app)
    allowed = client.get("/health", headers={"Origin": "https://localhost"})
    denied = client.get("/health", headers={"Origin": "https://evil.example"})
    assert allowed.headers.get("access-control-allow-origin") == "https://localhost"
    assert "access-control-allow-origin" not in denied.headers


def test_unexpected_error_hides_cause(world: World):
    """예상 밖 오류는 500 INTERNAL_ERROR이고 원인을 싣지 않음."""
    from tests.helpers import auth, login

    token = login(world.client)["accessToken"]
    world.records.find_records_by_owner = lambda member_id: 1 / 0  # type: ignore[method-assign,assignment]
    r = world.client.get("/api/me/records", headers=auth(token))
    assert r.status_code == 500
    assert r.json()["code"] == "INTERNAL_ERROR"
    assert "division" not in r.text
