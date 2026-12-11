"""조립 시험(DB 없음). 이름 겹침 해결, 운영 안전 검사, 환경 정리, 경로·CORS·계약 일치를 확인함."""

import ast
import os
import sys
from pathlib import Path

import pytest
import yaml
from fastapi.testclient import TestClient

from server import compose
from server.service_loader import DELIVERY_ALIAS, DELIVERY_DIR, RECORD_ALIAS, RECORD_DIR, load_service_package
from server.settings import ServerSettings, clear_blank_aws_variables

ROOT = Path(__file__).resolve().parents[2]
CONTRACTS = [ROOT / "docs/design/api/record-service-api.yaml", ROOT / "docs/design/api/delivery-service-api.yaml"]
METHODS = {"get", "post", "put", "patch", "delete"}


@pytest.fixture
def app(offline_env: None):
    return compose.create_app(ServerSettings(cors_allowed_origins="https://localhost, http://localhost:3000"))


def test_two_service_packages_load_under_distinct_aliases(offline_env: None):
    record = load_service_package(RECORD_ALIAS, RECORD_DIR)
    delivery = load_service_package(DELIVERY_ALIAS, DELIVERY_DIR)
    assert record is not delivery
    assert Path(record.__file__).parent == RECORD_DIR / "app"
    assert Path(delivery.__file__).parent == DELIVERY_DIR / "app"
    for module in list(sys.modules.values()):
        origin = getattr(module, "__file__", None) or ""
        if module.__name__.startswith(f"{RECORD_ALIAS}."):
            assert origin.startswith(str(RECORD_DIR / "app"))
        if module.__name__.startswith(f"{DELIVERY_ALIAS}."):
            assert origin.startswith(str(DELIVERY_DIR / "app"))
    assert "app" not in sys.modules  # 서비스 패키지가 원래 이름 app으로는 등록되지 않음


def test_loader_rejects_missing_package(tmp_path: Path):
    with pytest.raises(FileNotFoundError):
        load_service_package("ghost_app", tmp_path)
    assert "ghost_app" not in sys.modules


def test_only_root_server_imports_both_services():
    """칸막이 점검: 각 서비스 소스는 서로를 import하지 않음(AST 검사). 둘을 함께 쓰는 곳은 server/뿐임."""
    pairs = {
        RECORD_DIR: ("delivery_app", "delivery_service", "delivery-service"),
        DELIVERY_DIR: ("record_app", "record_service", "record-service"),
    }
    for service_dir, forbidden in pairs.items():
        for source in (service_dir / "app").rglob("*.py"):
            for node in ast.walk(ast.parse(source.read_text(encoding="utf-8"))):
                names = [a.name for a in node.names] if isinstance(node, ast.Import) else []
                if isinstance(node, ast.ImportFrom) and node.module:
                    names.append(node.module)
                assert not any(n.split(".")[0] in forbidden for n in names), f"{source}: {names}"


@pytest.mark.parametrize("app_env", ["production", "PRODUCTION", " Production "])
def test_production_with_fixed_now_refuses_to_start(offline_env: None, app_env: str):
    settings = ServerSettings(app_env=app_env, fixed_now="2026-12-10T12:00:00+09:00")
    with pytest.raises(compose.UnsafeConfigurationError):
        compose.create_app(settings)


@pytest.mark.parametrize(
    ("app_env", "fixed_now"),
    [
        ("production", None),
        ("production", ""),
        ("production", "  "),
        ("local", "2026-12-10T12:00:00+09:00"),
        ("local", None),
    ],
)
def test_other_combinations_start(offline_env: None, app_env: str, fixed_now: str | None):
    compose.create_app(ServerSettings(app_env=app_env, fixed_now=fixed_now))


def test_safety_check_runs_before_any_service_is_built(monkeypatch: pytest.MonkeyPatch):
    """운영 + FIXED_NOW면 필수 환경변수가 없어도(서비스 조립 전에) 안전 오류가 먼저 남."""
    for name in ("REC_DB_DSN", "DLV_DB_DSN", "TOKEN_SIGNING_KEY"):
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(compose.UnsafeConfigurationError):
        compose.create_app(ServerSettings(app_env="production", fixed_now="2026-12-10T12:00:00+09:00"))


def test_blank_aws_variables_are_cleared_once(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AWS_PROFILE", "")
    monkeypatch.setenv("AWS_ENDPOINT_URL_S3", "   ")
    assert sorted(clear_blank_aws_variables()) == ["AWS_ENDPOINT_URL_S3", "AWS_PROFILE"]
    assert "AWS_PROFILE" not in os.environ and "AWS_ENDPOINT_URL_S3" not in os.environ
    assert clear_blank_aws_variables() == []


def test_set_aws_variables_are_kept(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AWS_PROFILE", "local-profile")
    monkeypatch.setenv("AWS_ENDPOINT_URL_S3", "http://localhost:9000")
    assert clear_blank_aws_variables() == []
    assert os.environ["AWS_PROFILE"] == "local-profile"


def test_both_or_neither_service_bundle_must_be_given(offline_env: None):
    with pytest.raises(ValueError):
        compose.create_app(ServerSettings(), record_services=object())


def test_routes_match_both_contracts(app):
    """공개 창구 (메서드, 경로, operationId)가 두 계약 파일(yaml)을 합친 것과 같음. 내부 계약 2개는 HTTP 경로 아님."""
    expected = set()
    for contract in CONTRACTS:
        spec = yaml.safe_load(contract.read_text(encoding="utf-8"))
        for path, ops in spec["paths"].items():
            if path.startswith("/internal/"):
                continue
            expected |= {(m.upper(), "/api" + path, op["operationId"]) for m, op in ops.items() if m in METHODS}
    paths = app.openapi()["paths"]
    actual = {
        (m.upper(), p, op["operationId"]) for p, ops in paths.items() if p.startswith("/api") for m, op in ops.items()
    }
    assert actual == expected
    assert len(expected) == 28  # 기록 16 + 전달확인 12


def test_every_public_path_lives_under_api_except_health_alias(app):
    outside = {p for p in app.openapi()["paths"] if not p.startswith("/api")}
    assert outside == set()  # /health 별칭은 계약 문서(openapi)에서 숨김
    reply = TestClient(app).get("/health")  # 기동 확인 별칭은 살아 있음(사진 저장소 상태에 따라 200 또는 503)
    assert reply.status_code in {200, 503}
    assert set(reply.json()["checks"]) == {"database", "photoStore"}


def test_docs_and_openapi_are_open(app):
    client = TestClient(app)
    assert client.get("/docs").status_code == 200
    schema = client.get("/openapi.json")
    assert schema.status_code == 200
    assert schema.json()["openapi"].startswith("3.")


def test_cors_allows_only_configured_origins(app):
    client = TestClient(app)
    for origin in ("https://localhost", "http://localhost:3000"):
        reply = client.options(
            "/api/me/records",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "authorization,idempotency-key",
            },
        )
        assert reply.status_code == 200
        assert reply.headers["access-control-allow-origin"] == origin
        assert reply.headers["access-control-allow-credentials"] == "true"
    denied = client.options(
        "/api/me/records", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"}
    )
    assert "access-control-allow-origin" not in denied.headers


def test_unauthenticated_calls_are_refused_for_both_services(app):
    """두 서비스의 보호 창구가 모두 같은 앱에서 로그인 없이 401을 돌려줌."""
    client = TestClient(app)
    record = client.get("/api/me/records")
    delivery = client.get("/api/records/00000000-0000-4000-8000-000000000202/landlord-status")
    assert record.status_code == delivery.status_code == 401
    assert record.json()["code"] == delivery.json()["code"] == "UNAUTHENTICATED"


def test_validation_error_shape_is_the_same_for_both_services(app):
    """입력 검사 처리기는 나중에 등록한 쪽이 이김. 어느 서비스 경로든 400에 같은 본문 모양이어야 함."""
    client = TestClient(app)
    login = client.post("/api/auth/kakao/app-login", json={})
    events = client.post("/api/links/some-link-token-value/login-events", json={})
    for reply in (login, events):
        assert reply.status_code == 400
        body = reply.json()
        assert body["code"] == "VALIDATION_FAILED"
        assert body["fieldErrors"] and {"field", "reason"} <= body["fieldErrors"][0].keys()
        assert body["traceId"]


def test_openapi_required_fields_match_design_contracts(app):
    """BE-INT-04: 실제 openapi의 schema별 required 목록이 설계 yaml과 같음(`-Output` 접미사는 떼고 비교)."""
    served = app.openapi()["components"]["schemas"]
    mismatches: list[str] = []
    checked = 0
    for contract in CONTRACTS:
        designed = yaml.safe_load(contract.read_text(encoding="utf-8"))["components"]["schemas"]
        for name, schema in served.items():
            base = name.removesuffix("-Output").removesuffix("-Input")
            design = designed.get(base)
            if design is None or "properties" not in design:
                continue
            checked += 1
            actual, expected = set(schema.get("required", [])), set(design.get("required", []))
            if actual != expected:
                mismatches.append(
                    f"{contract.name} {name}: 서버만 {sorted(actual - expected)}, yaml만 {sorted(expected - actual)}"
                )
    assert checked > 30
    assert mismatches == []


def test_every_response_carries_no_store_and_nosniff_headers(app):
    """개인 정보가 든 응답이 저장·추측되지 않도록 성공·오류 응답 모두에 보안 머리글이 붙음(D-11)."""
    client = TestClient(app)
    for reply in (client.get("/api/me/records"), client.get("/api/nope"), client.get("/health")):
        assert reply.headers["cache-control"] == "no-store"
        assert reply.headers["x-content-type-options"] == "nosniff"


def test_unknown_path_and_wrong_method_share_the_common_error_shape(app):
    """조립된 앱에서도 404·405가 두 서비스 공통 오류 모양(code·message·traceId)임(D-08)."""
    client = TestClient(app)
    missing, wrong = client.get("/api/nope"), client.delete("/api/me/records")
    assert (missing.status_code, wrong.status_code) == (404, 405)
    for reply in (missing, wrong):
        assert set(reply.json()) == {"code", "message", "traceId"}
