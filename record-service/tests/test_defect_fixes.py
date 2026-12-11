"""API 시험 결함(D-02·D-05·D-06·D-07·D-08·D-10·D-12·D-13) 수정 확인 시험."""

import uuid

import jwt
import pytest

from app.application.models import ErrorCode, RecordError
from app.infrastructure.jwt_auth_token import JwtAuthToken
from tests.conftest import World
from tests.fakes import NOW, MutableClock
from tests.helpers import CONSENT, auth, confirm, create_record, fill_required, login, upload

KEY = "signing-key-for-test-purposes-32bytes!"
MEMBER = "3f2c1b0a-6d5e-4f7a-8b9c-0d1e2f3a4b5c"
NONCE = "n0nce5Lk2Pq8Rt1W"
LINK = "q8ZtM3vR0pLw6YbN2xKc4HsD7fJa9GeU"


def _sign(**claims: object) -> str:
    return jwt.encode(claims, KEY, algorithm="HS256")


@pytest.mark.parametrize(
    "claims",
    [
        {"sub": "abc", "exp": 4102444800},
        {"sub": "x' OR '1'='1", "exp": 4102444800},
        {"sub": MEMBER, "exp": "never"},
        {"sub": MEMBER, "exp": None},
    ],
    ids=["sub-not-uuid", "sub-sql-chars", "exp-string", "exp-null"],
)
def test_token_with_malformed_claims_is_401_not_500(claims: dict[str, object]):
    """서명이 맞아도 sub가 UUID가 아니거나 exp가 숫자가 아니면 RecordError(UNAUTHENTICATED)로 거절함(D-02)."""
    auth_token = JwtAuthToken(KEY, 100, MutableClock(NOW))
    with pytest.raises(RecordError) as caught:
        auth_token.verify(_sign(**claims))
    assert caught.value.code is ErrorCode.UNAUTHENTICATED


def test_malformed_claims_token_gets_401_over_http(world: World):
    """서명이 맞는 엉뚱한 클레임 토큰은 창구에서 401임(StaticTokens가 아니라 진짜 JWT 검사는 위 시험이 맡음)."""
    assert world.client.get("/api/me/records", headers={"Authorization": "Bearer not-a-token"}).status_code == 401


def test_consent_values_must_be_real_booleans(world: World):
    """동의 칸에 문자열 "yes"·숫자 1을 보내면 카카오를 부르기 전에 400임(D-10)."""
    base = {"authorizationCode": "u1", "redirectUri": "bangjeung://auth"}
    for field, value in (("privacyAgreed", "yes"), ("over14Confirmed", 1), ("privacyAgreed", "true")):
        r = world.client.post("/api/auth/kakao/app-login", json={**base, "consent": {**CONSENT, field: value}})
        assert r.status_code == 400, (field, value)
        assert r.json()["code"] == "VALIDATION_FAILED"
    ok = world.client.post("/api/auth/kakao/app-login", json={**base, "consent": CONSENT})
    assert ok.status_code == 200


def test_move_out_date_cannot_precede_move_in_date(world: World):
    """퇴거 예정일이 입주일보다 앞서면 저장·변경 모두 400(moveOutDate 칸), 같은 날은 허용함(D-05)."""
    token = login(world.client)["accessToken"]
    body = {"address": "a", "addressDetail": "b", "moveInDate": "2026-12-01"}
    bad = world.client.post("/api/records", headers=auth(token), json={**body, "moveOutDate": "2020-01-01"})
    assert bad.status_code == 400
    assert bad.json()["code"] == "VALIDATION_FAILED"
    assert bad.json()["fieldErrors"][0]["field"] == "moveOutDate"
    assert world.records.records == {}
    same = world.client.post("/api/records", headers=auth(token), json={**body, "moveOutDate": "2026-12-01"})
    assert same.status_code == 201
    none = world.client.post("/api/records", headers=auth(token), json=body)
    assert none.status_code == 201
    record_id = same.json()["recordId"]
    patched = world.client.patch(
        f"/api/records/{record_id}/move-out-date", headers=auth(token), json={"moveOutDate": "2026-11-30"}
    )
    assert patched.status_code == 400
    assert patched.json()["fieldErrors"][0]["field"] == "moveOutDate"
    fine = world.client.patch(
        f"/api/records/{record_id}/move-out-date", headers=auth(token), json={"moveOutDate": "2028-01-01"}
    )
    assert fine.status_code == 200


def test_deleted_photo_original_url_is_404(world: World):
    """지운 사진은 주인이 물어도 원본 읽기 주소를 내주지 않고 404임(D-06)."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    photo_no = upload(world.client, token, record_id).json()["photoNo"]
    assert world.client.get(f"/api/photos/{photo_no}/original-url", headers=auth(token)).status_code == 200
    assert world.client.delete(f"/api/photos/{photo_no}", headers=auth(token)).status_code == 204
    r = world.client.get(f"/api/photos/{photo_no}/original-url", headers=auth(token))
    assert (r.status_code, r.json()["code"]) == (404, "RESOURCE_NOT_FOUND")


def test_callback_deletes_nonce_cookie_with_the_path_it_was_set_on(world: World):
    """돌아오기 응답이 1회용 값 쿠키를 지울 때 심을 때와 같은 Path(/api/auth)를 씀(D-07)."""
    r = world.client.get(
        "/api/auth/kakao/web-callback",
        params={"code": "c1", "state": f"{LINK}.{NONCE}"},
        cookies={"bj_oauth_nonce": NONCE},
        follow_redirects=False,
    )
    deleted = next(c for c in r.headers.get_list("set-cookie") if c.startswith("bj_oauth_nonce="))
    assert "Path=/api/auth" in deleted
    assert "Max-Age=0" in deleted
    session = next(c for c in r.headers.get_list("set-cookie") if c.startswith("bj_session="))
    assert "Path=/api;" in session + ";"


def test_unknown_path_and_wrong_method_use_common_error_shape(world: World):
    """없는 경로 404·허용 안 된 메서드 405도 code·message·traceId 모양이고 Allow 머리글은 유지함(D-08)."""
    missing = world.client.get("/api/nope")
    assert missing.status_code == 404
    assert set(missing.json()) == {"code", "message", "traceId"}
    assert missing.json()["code"] == "RESOURCE_NOT_FOUND"
    wrong = world.client.delete("/api/me/records")
    assert wrong.status_code == 405
    assert set(wrong.json()) == {"code", "message", "traceId"}
    assert "GET" in wrong.headers["allow"]


def test_addition_same_key_race_replays_instead_of_422(world: World):
    """같은 요청 키가 동시에 와서 사진이 이미 묶인 뒤 검사에 걸려도 422 대신 첫 결과를 replay로 돌려줌(D-12)."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    fill_required(world.client, token, record_id)
    assert confirm(world.client, token, record_id).status_code == 200
    photo = upload(world.client, token, record_id, "WINDOW", "ADDITION").json()["photoNo"]
    key = str(uuid.uuid4())
    url = f"/api/records/{record_id}/additions"
    payload = {"photoNos": [photo], "label": "STAIN", "text": "창가"}
    headers = {**auth(token), "Idempotency-Key": key}
    first = world.client.post(url, headers=headers, json=payload)
    assert first.status_code == 201

    real = world.records.find_idempotent_result
    calls = {"n": 0}

    def stale_first_lookup(scope):  # type: ignore[no-untyped-def]
        """첫 조회는 아직 저장 전이던 시점을 흉내 내 비어 있고, 두 번째부터 실제 결과를 줌."""
        calls["n"] += 1
        return None if calls["n"] == 1 else real(scope)

    world.records.find_idempotent_result = stale_first_lookup  # type: ignore[method-assign]
    raced = world.client.post(url, headers=headers, json=payload)
    assert (raced.status_code, raced.json()["replayed"]) == (200, True)
    assert raced.json()["additionId"] == first.json()["additionId"]
    # 다른 키로 같은 사진을 또 묶으려는 것은 그대로 거절함
    world.records.find_idempotent_result = real  # type: ignore[method-assign]
    other = world.client.post(url, headers={**auth(token), "Idempotency-Key": str(uuid.uuid4())}, json=payload)
    assert other.status_code in (409, 422)


def test_sixth_photo_is_rejected_before_anything_is_written_to_storage(world: World):
    """공간 5장을 넘는 6번째 올리기는 저장소에 파일을 쓰기 전에 409임(D-13)."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    for _ in range(5):
        assert upload(world.client, token, record_id).status_code == 201
    saved_before = dict(world.storage.saved)
    world.storage.fail = True  # 저장소가 죽어 있어도 409가 먼저 나와야 함
    r = upload(world.client, token, record_id)
    assert (r.status_code, r.json()["code"]) == (409, "SPACE_PHOTO_LIMIT_EXCEEDED")
    assert world.storage.saved == saved_before
    assert world.alerts.sent == []
    world.storage.fail = False
    # 지문값이 어긋난 사진은 5장에 세지 않으므로 상한 검사에 걸리지 않음
    assert upload(world.client, token, record_id, client_hash="0" * 64).status_code == 201


def test_confirm_unmet_requirements_do_not_touch_storage(world: World):
    """필수 공간이 비어 있는 확정은 저장소 확인 없이 DB만으로 422이고, 저장소가 죽어 있어도 같은 답임(D-13)."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    assert upload(world.client, token, record_id, "ROOM").status_code == 201
    asked: list[list[str]] = []

    def failing_find_missing(keys: list[str]) -> list[str]:
        asked.append(keys)
        raise RecordError(ErrorCode.PHOTO_STORE_FAILED, "저장소를 쓸 수 없어요")

    world.storage.find_missing = failing_find_missing  # type: ignore[method-assign]
    r = confirm(world.client, token, record_id)
    assert (r.status_code, r.json()["code"]) == (422, "CONFIRM_REQUIREMENTS_UNMET")
    assert asked == []
    fill_required(world.client, token, record_id)
    ok = confirm(world.client, token, record_id)
    assert ok.status_code == 503  # DB 조건을 다 채우면 그제서야 저장소를 확인하다 실패함
    assert len(asked) == 1
