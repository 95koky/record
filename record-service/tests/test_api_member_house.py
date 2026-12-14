"""회원·집 정보 창구 시험(가짜 포트, 실제 라우터·서비스)."""

import uuid

from tests.conftest import World
from tests.helpers import CONSENT, auth, create_record, login


def test_login_creates_member_and_next_screen_is_house_info(world: World):
    """처음 로그인하면 회원이 만들어지고 다음 화면은 집 정보 입력임."""
    body = login(world.client)
    assert body["tokenType"] == "Bearer"
    assert body["nextScreen"] == "HOUSE_INFO"
    assert "draftRecordId" not in body
    assert len(world.members.by_account) == 1


def test_login_is_idempotent_per_account(world: World):
    """같은 계정이 다시 로그인하면 같은 회원 번호를 받음."""
    assert login(world.client)["memberId"] == login(world.client)["memberId"]


def test_login_with_draft_returns_progress_board(world: World):
    """초안이 있으면 진행판으로 보내고 초안 번호를 알려 줌."""
    token = login(world.client)["accessToken"]
    record_id = create_record(world.client, token)
    again = login(world.client)
    assert again["nextScreen"] == "PROGRESS_BOARD"
    assert again["draftRecordId"] == record_id


def test_login_consent_and_age_and_redirect_checks(world: World):
    """동의 누락·만 14세 미만·돌아올 주소 불일치를 코드로 구분함."""
    base = {"authorizationCode": "u1", "redirectUri": "bangjeung://auth"}
    r = world.client.post("/api/auth/kakao/app-login", json={**base, "consent": {**CONSENT, "privacyAgreed": False}})
    assert (r.status_code, r.json()["code"]) == (400, "CONSENT_REQUIRED")
    r = world.client.post("/api/auth/kakao/app-login", json={**base, "consent": {**CONSENT, "over14Confirmed": False}})
    assert (r.status_code, r.json()["code"]) == (400, "UNDER_AGE_14")
    r = world.client.post("/api/auth/kakao/app-login", json={**base, "redirectUri": "x://y", "consent": CONSENT})
    assert r.status_code == 400
    assert r.json()["fieldErrors"][0]["field"] == "redirectUri"


def test_login_kakao_failure_keeps_contract_message_and_alerts(world: World):
    """카카오 인증 실패는 401과 계약 문구, 장애는 503과 알림."""
    body = {"authorizationCode": "bad", "redirectUri": "bangjeung://auth", "consent": CONSENT}
    r = world.client.post("/api/auth/kakao/app-login", json=body)
    assert (r.status_code, r.json()["code"]) == (401, "KAKAO_AUTH_FAILED")
    assert r.json()["message"] == "로그인해야 기록을 시작할 수 있어요"
    assert r.json()["traceId"]
    r = world.client.post("/api/auth/kakao/app-login", json={**body, "authorizationCode": "down"})
    assert (r.status_code, r.json()["code"]) == (503, "IDP_UNAVAILABLE")
    assert len(world.alerts.sent) == 2


def test_auth_checked_before_body_validation(world: World):
    """로그인 없는 요청은 본문이 틀려도 401이 먼저임."""
    r = world.client.post("/api/records", json={})
    assert (r.status_code, r.json()["code"]) == (401, "UNAUTHENTICATED")
    r = world.client.post("/api/records", headers={"Authorization": "Bearer nope"}, json={})
    assert r.status_code == 401


def test_house_validation_errors_use_camel_case_fields(world: World):
    """입력 오류는 400과 camelCase 칸 이름임. 미래 입주일도 거절함."""
    token = login(world.client)["accessToken"]
    r = world.client.post("/api/records", headers=auth(token), json={"address": "a"})
    assert r.status_code == 400
    assert {f["field"] for f in r.json()["fieldErrors"]} >= {"addressDetail", "moveInDate"}
    r = world.client.post(
        "/api/records",
        headers=auth(token),
        json={"address": "a", "addressDetail": "b", "moveInDate": "2027-01-01"},
    )
    assert r.status_code == 400
    assert r.json()["fieldErrors"][0]["field"] == "moveInDate"


def test_house_move_in_lower_bound_is_two_years_back(world: World):
    """D-05: 입주일은 오늘(시험 시계 2026-12-11)의 2년 전 같은 날까지 허용하고 그보다 앞서면 400임."""
    token = login(world.client)["accessToken"]
    body = {"address": "a", "addressDetail": "b"}
    for old in ("1900-01-01", "2024-12-10"):
        r = world.client.post("/api/records", headers=auth(token), json={**body, "moveInDate": old})
        assert r.status_code == 400, old
        assert r.json()["fieldErrors"][0]["field"] == "moveInDate"
    r = world.client.post("/api/records", headers=auth(token), json={**body, "moveInDate": "2024-12-11"})
    assert r.status_code == 201


def test_house_accepts_blank_address_detail_but_not_missing_or_too_long(world: World):
    """BE-INT-01: 동·호수는 빈 문자열도 저장됨. 칸이 없거나 50자를 넘으면 400임(yaml required, maxLength)."""
    token = login(world.client)["accessToken"]
    body = {"address": "서울시 마포구 1", "moveInDate": "2026-12-01"}
    saved = world.client.post("/api/records", headers=auth(token), json={**body, "addressDetail": ""})
    assert saved.status_code == 201, saved.text
    mine = world.client.get("/api/me/records", headers=auth(token))
    assert [r["addressDetail"] for r in mine.json()["records"]] == [""]
    missing = world.client.post("/api/records", headers=auth(token), json=body)
    assert missing.status_code == 400
    assert missing.json()["fieldErrors"][0]["field"] == "addressDetail"
    long = world.client.post("/api/records", headers=auth(token), json={**body, "addressDetail": "가" * 51})
    assert long.status_code == 400


def test_house_alert_dates_and_move_out_change_with_ownership(world: World):
    """퇴거 알림 날짜 3개를 계산하고, 남의 기록은 403, 없는 기록은 404임."""
    token = login(world.client)["accessToken"]
    other = login(world.client, "u2")["accessToken"]
    r = world.client.post(
        "/api/records",
        headers=auth(token),
        json={"address": "a", "addressDetail": "b", "moveInDate": "2026-12-01", "moveOutDate": "2028-03-31"},
    )
    assert r.json()["moveOutAlertDates"] == ["2028-02-29", "2028-03-17", "2028-03-31"]
    record_id = r.json()["recordId"]
    patch = {"moveOutDate": "2028-05-15"}
    ok = world.client.patch(f"/api/records/{record_id}/move-out-date", headers=auth(token), json=patch)
    assert ok.status_code == 200
    assert ok.json()["moveOutAlertDates"] == ["2028-04-15", "2028-05-01", "2028-05-15"]
    assert (
        world.client.patch(f"/api/records/{record_id}/move-out-date", headers=auth(other), json=patch).status_code
        == 403
    )
    missing = str(uuid.uuid4())
    assert (
        world.client.patch(f"/api/records/{missing}/move-out-date", headers=auth(token), json=patch).status_code == 404
    )
    bad = world.client.patch("/api/records/not-a-uuid/move-out-date", headers=auth(token), json=patch)
    assert bad.status_code == 400
