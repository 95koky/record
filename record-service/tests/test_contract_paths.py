"""구현한 경로·메서드가 계약 파일(yaml)과 같은지 비교함(공개 16개, 내부 계약 2개는 HTTP 경로가 아님)."""

from pathlib import Path

import pytest

from tests.conftest import World

yaml = pytest.importorskip("yaml")
CONTRACT = Path(__file__).resolve().parents[2] / "docs/design/api/record-service-api.yaml"


@pytest.mark.skipif(not CONTRACT.exists(), reason="계약 파일 없음")
def test_routes_match_contract(world: World):
    """공개 창구의 (메서드, 경로) 집합과 operationId가 yaml과 같음."""
    spec = yaml.safe_load(CONTRACT.read_text(encoding="utf-8"))
    expected = {
        (method.upper(), "/api" + path, op["operationId"])
        for path, ops in spec["paths"].items()
        if not path.startswith("/internal/")
        for method, op in ops.items()
        if method in {"get", "post", "put", "patch", "delete"}
    }
    paths = world.client.app.openapi()["paths"]  # type: ignore[attr-defined]
    actual = {
        (method.upper(), path, op["operationId"])
        for path, ops in paths.items()
        if path.startswith("/api")
        for method, op in ops.items()
    }
    assert actual == expected
    assert len(expected) == 16
