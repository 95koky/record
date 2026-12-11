"""표현 계층 헬스체크 테스트."""

from fastapi.testclient import TestClient

from app.application.models import ApiConfig
from app.presentation.api import create_app


class FakeServices:
    """서비스 묶음 모양의 가짜. 헬스체크가 서비스 조립 없이 동작함을 확인하는 용도."""


def test_health_returns_up_without_backing_services():
    """환경변수·백킹서비스 없이 /health가 UP을 반환함."""
    app = create_app(FakeServices(), ApiConfig())  # type: ignore[arg-type]
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "UP"}


def test_cors_allows_only_configured_origin():
    """설정된 Origin만 CORS 허용 헤더를 받음."""
    app = create_app(FakeServices(), ApiConfig(cors_allowed_origins=["https://localhost"]))  # type: ignore[arg-type]
    client = TestClient(app)
    allowed = client.get("/health", headers={"Origin": "https://localhost"})
    denied = client.get("/health", headers={"Origin": "https://evil.example"})
    assert allowed.headers.get("access-control-allow-origin") == "https://localhost"
    assert "access-control-allow-origin" not in denied.headers
