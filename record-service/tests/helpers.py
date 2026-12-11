"""API 시험 공통 도우미."""

import hashlib
import uuid
from typing import Any

from fastapi.testclient import TestClient

REQUIRED = ["ENTRANCE", "ROOM", "KITCHEN", "BATHROOM"]
ALL_SPACES = ["ENTRANCE", "ROOM", "KITCHEN", "BATHROOM", "WINDOW", "OTHER_ROOM", "BALCONY", "CLOSET", "APPLIANCE"]
CONSENT = {"privacyAgreed": True, "over14Confirmed": True, "policyVersion": "v1"}


def login(client: TestClient, code: str = "u1") -> dict[str, Any]:
    """앱 로그인 후 응답 본문을 돌려줌."""
    response = client.post(
        "/api/auth/kakao/app-login",
        json={"authorizationCode": code, "redirectUri": "bangjeung://auth", "consent": CONSENT},
    )
    assert response.status_code == 200, response.text
    return response.json()


def auth(token: str) -> dict[str, str]:
    """Bearer 헤더."""
    return {"Authorization": f"Bearer {token}"}


def create_record(client: TestClient, token: str, move_in: str = "2026-12-10") -> str:
    """집 정보를 저장하고 기록 번호를 돌려줌."""
    response = client.post(
        "/api/records",
        headers=auth(token),
        json={
            "address": "서울시 마포구 1",
            "addressDetail": "101호",
            "moveInDate": move_in,
            "moveOutDate": "2028-12-10",
        },
    )
    assert response.status_code == 201, response.text
    return str(response.json()["recordId"])


def upload(
    client: TestClient,
    token: str,
    record_id: str,
    space: str = "ROOM",
    phase: str = "MOVE_IN",
    content: bytes | None = None,
    photo_no: str | None = None,
    status: str = "NO_DEFECT",
    client_hash: str | None = None,
    content_type: str = "image/jpeg",
    shot: str = "WIDE",
    extra: dict[str, str] | None = None,
) -> Any:
    """사진 1장을 올리고 응답을 돌려줌."""
    body = content if content is not None else uuid.uuid4().hex.encode()
    data = {
        "photoNo": photo_no or str(uuid.uuid4()),
        "spaceCode": space,
        "spaceStatus": status,
        "shotType": shot,
        "phase": phase,
        "clientHash": client_hash or hashlib.sha256(body).hexdigest(),
        **(extra or {}),
    }
    return client.post(
        f"/api/records/{record_id}/photos",
        headers=auth(token),
        data=data,
        files={"file": ("a.jpg", body, content_type)},
    )


def fill_required(client: TestClient, token: str, record_id: str, phase: str = "MOVE_IN") -> list[str]:
    """필수 공간 4곳에 사진을 1장씩 올리고 사진 번호를 돌려줌."""
    numbers = []
    for space in REQUIRED:
        response = upload(client, token, record_id, space, phase)
        assert response.status_code == 201, response.text
        numbers.append(response.json()["photoNo"])
    return numbers


def confirm(client: TestClient, token: str, record_id: str, phase: str = "MOVE_IN", key: str | None = None) -> Any:
    """기록 확정 요청."""
    return client.post(
        f"/api/records/{record_id}/confirm",
        headers={**auth(token), "Idempotency-Key": key or str(uuid.uuid4())},
        json={"phase": phase},
    )
