"""창구 시험. 가짜 포트를 주입한 서비스로 상태 코드·오류 본문·인증 방식을 확인함."""

import uuid

import yaml
from fastapi.testclient import TestClient

from app.application.models import ApiConfig, ShareLinkRequest
from app.domain.models import DraftKind
from app.presentation.api import create_app, mask_link_token
from tests.conftest import World

YAML_PATH = "../docs/design/api/delivery-service-api.yaml"


def client_for(world: World) -> TestClient:
    return TestClient(create_app(world.services, ApiConfig()), raise_server_exceptions=False)


def bearer(member: str) -> dict[str, str]:
    return {"Authorization": f"Bearer member:{member}"}


def test_12개_경로가_계약_파일과_일치(world: World):
    spec = yaml.safe_load(open(YAML_PATH, encoding="utf-8"))
    expected = {
        (method.upper(), "/api" + path)
        for path, item in spec["paths"].items()
        for method in item
        if method in {"get", "post", "put", "patch", "delete"}
    }
    paths = create_app(world.services, ApiConfig()).openapi()["paths"]
    actual = {(method.upper(), path) for path, item in paths.items() if path.startswith("/api") for method in item}
    assert len(expected) == 12
    assert expected == actual


def test_인증이_필요한_창구는_로그인_없이_401이고_추적번호가_문자열(world: World):
    response = client_for(world).get(f"/api/records/{world.record_id}/landlord-status")
    assert response.status_code == 401
    body = response.json()
    assert body["code"] == "UNAUTHENTICATED" and isinstance(body["traceId"], str)


def test_401이_본문_검증_400보다_먼저(world: World):
    response = client_for(world).post(f"/api/records/{world.record_id}/share-link", json={})
    assert response.status_code == 401


def test_링크_만들기_Bearer와_쿠키_둘_다_통과(world: World):
    client = client_for(world)
    url = f"/api/records/{world.record_id}/share-link"
    ok = client.post(url, json={"draftKind": "FIRST"}, headers=bearer(world.owner))
    assert ok.status_code == 200 and ok.json()["linkUrl"].startswith("https://app.test/l/")
    client.cookies.set("bj_session", f"member:{world.owner}")
    assert client.post(url, json={"draftKind": "FIRST"}).status_code == 200


def test_본문이_틀리면_400_칸별_이유(world: World):
    response = client_for(world).post(
        f"/api/records/{world.record_id}/share-link", json={"draftKind": "THIRD"}, headers=bearer(world.owner)
    )
    body = response.json()
    assert response.status_code == 400 and body["code"] == "VALIDATION_FAILED" and body["fieldErrors"]


def test_보냄_기록_201_재전송_200_키없음_400(world: World):
    client = client_for(world)
    world.services.link.get_or_create_share_link(
        world.owner, world.record_id, ShareLinkRequest(draftKind=DraftKind.FIRST)
    )
    url = f"/api/records/{world.record_id}/deliveries"
    payload = {"channel": "KAKAOTALK", "round": "FIRST"}
    assert client.post(url, json=payload, headers=bearer(world.owner)).json()["code"] == "IDEMPOTENCY_KEY_REQUIRED"
    headers = {**bearer(world.owner), "Idempotency-Key": str(uuid.uuid4())}
    first = client.post(url, json=payload, headers=headers)
    again = client.post(url, json=payload, headers=headers)
    assert (first.status_code, again.status_code) == (201, 200)
    assert again.json()["replayed"] is True and again.json()["deliveryId"] == first.json()["deliveryId"]
    changed = client.post(url, json={"channel": "SMS", "round": "FIRST"}, headers=headers)
    assert changed.status_code == 422 and changed.json()["code"] == "IDEMPOTENCY_KEY_REUSED"


def test_로그인_없는_창구와_쿠키_속성(world: World):
    client = client_for(world)
    world.services.link.get_or_create_share_link(
        world.owner, world.record_id, ShareLinkRequest(draftKind=DraftKind.FIRST)
    )
    token = world.repository.find_active_link_by_record(world.record_id).token
    assert client.get(f"/api/links/{token}").status_code == 200
    started = client.post(f"/api/links/{token}/login-start")
    assert started.status_code == 200 and started.json()["authorizeUrl"].startswith("https://kakao.test/")
    cookie = started.headers["set-cookie"].lower()
    for part in ("httponly", "secure", "samesite=lax", "path=/api/auth", "max-age=600"):
        assert part in cookie
    event = client.post(f"/api/links/{token}/login-events", json={"kind": "LOGIN_CANCELLED"})
    assert event.status_code == 204
    assert client.get("/api/links/" + "a" * 43).status_code == 404


def test_열람과_응답_전체_흐름(world: World):
    client = client_for(world)
    world.services.link.get_or_create_share_link(
        world.owner, world.record_id, ShareLinkRequest(draftKind=DraftKind.FIRST)
    )
    token = world.repository.find_active_link_by_record(world.record_id).token
    assert client.post(f"/api/links/{token}/views").status_code == 401
    viewed = client.post(f"/api/links/{token}/views", headers=bearer(world.landlord))
    assert viewed.status_code == 200 and viewed.json()["mode"] == "LANDLORD"
    assert client.post(f"/api/links/{token}/views", headers=bearer(world.other)).status_code == 403
    headers = {**bearer(world.landlord), "Idempotency-Key": str(uuid.uuid4())}
    body = {"target": {"scope": "ALL"}, "kind": "ACKNOWLEDGED"}
    assert client.post(f"/api/links/{token}/responses", json=body, headers=headers).status_code == 201
    assert client.post(f"/api/links/{token}/responses", json=body, headers=headers).status_code == 200
    upload = client.post(
        f"/api/links/{token}/objection-photos",
        files={"file": ("a.jpg", b"fake", "image/jpeg")},
        headers=bearer(world.landlord),
    )
    assert upload.status_code == 201 and upload.json()["photoKey"].startswith("dlv/")
    text = client.post(
        f"/api/links/{token}/objection-photos",
        files={"file": ("a.txt", b"x", "text/plain")},
        headers=bearer(world.landlord),
    )
    assert text.status_code == 415
    status = client.get(f"/api/records/{world.record_id}/landlord-status", headers=bearer(world.owner))
    assert status.status_code == 200 and status.json()["stage"] == "ACKNOWLEDGED"


def test_링크_값은_접속_기록에서_가림():
    assert (
        mask_link_token("POST /api/links/" + "a" * 43 + "/views HTTP/1.1")
        == "POST /api/links/{linkToken}/views HTTP/1.1"
    )
