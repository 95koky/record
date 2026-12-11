"""임대인 웹 로그인 돌아오기 시험."""

from tests.conftest import World

TOKEN = "q8ZtM3vR0pLw6YbN2xKc4HsD7fJa9GeU"
NONCE = "n0nce5Lk2Pq8Rt1W"
STATE = f"{TOKEN}.{NONCE}"
URL = "/api/auth/kakao/web-callback"


def test_success_sets_session_cookie_and_clears_nonce(world: World):
    """성공하면 고정 경로 ?login=ok로 302, 세션 쿠키(HttpOnly·Secure·Lax·Path=/api)를 심고 1회용 값을 지움."""
    r = world.client.get(
        URL, params={"code": "c1", "state": STATE}, cookies={"bj_oauth_nonce": NONCE}, follow_redirects=False
    )
    assert r.status_code == 302
    assert r.headers["location"] == f"/l/{TOKEN}?login=ok"
    cookies = r.headers.get_list("set-cookie")
    session = next(c for c in cookies if c.startswith("bj_session="))
    for part in ("HttpOnly", "Secure", "SameSite=lax", "Path=/api"):
        assert part.lower() in session.lower()
    assert any(c.startswith("bj_oauth_nonce=") and "Max-Age=0" in c for c in cookies)
    member = world.members.by_account["kakao-c1"]
    assert member.policy_version == "landlord-v1"
    assert member.privacy_agreed_at == member.created_at


def test_failures_redirect_with_login_fail(world: World):
    """취소(error)·코드 없음·1회용 값 불일치·카카오 실패는 모두 login=fail이고 쿠키를 심지 않음."""
    cases = [
        ({"state": STATE, "error": "access_denied"}, {"bj_oauth_nonce": NONCE}),
        ({"state": STATE}, {"bj_oauth_nonce": NONCE}),
        ({"state": STATE, "code": "c1"}, {"bj_oauth_nonce": "other-nonce-value-1"}),
        ({"state": STATE, "code": "c1"}, {}),
        ({"state": STATE, "code": "bad"}, {"bj_oauth_nonce": NONCE}),
    ]
    for params, cookies in cases:
        r = world.client.get(URL, params=params, cookies=cookies, follow_redirects=False)
        assert r.status_code == 302
        assert r.headers["location"] == f"/l/{TOKEN}?login=fail"
        assert not any(c.startswith("bj_session=") for c in r.headers.get_list("set-cookie"))
    assert world.members.by_account == {}


def test_bad_state_is_400_never_redirects_to_it(world: World):
    """state가 주소 같은 위조 값이면 400이고 그 주소로 보내지 않음."""
    for state in ("https://evil.example", "short.x", f"{TOKEN}"):
        r = world.client.get(URL, params={"state": state, "code": "c1"}, follow_redirects=False)
        assert r.status_code == 400
        assert "location" not in r.headers


def test_session_cookie_authenticates_api(world: World):
    """웹 로그인으로 받은 쿠키로 인증이 통과함(Bearer 없이)."""
    r = world.client.get(
        URL, params={"code": "c2", "state": STATE}, cookies={"bj_oauth_nonce": NONCE}, follow_redirects=False
    )
    session = next(c for c in r.headers.get_list("set-cookie") if c.startswith("bj_session="))
    value = session.split(";")[0].split("=", 1)[1]
    ok = world.client.get("/api/me/records", cookies={"bj_session": value})
    assert ok.status_code == 200
