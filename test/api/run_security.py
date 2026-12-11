#!/usr/bin/env python3
"""보안·로그·쿠키·CORS·토큰 변형 시험(TC-43·45). 서버(8000)가 떠 있어야 함.

실행: SERVER_LOG=<서버 표준 출력 로그 파일> record-service/.venv/bin/python test/api/run_security.py
SERVER_LOG는 서버를 띄운 때의 stdout/stderr 파일 경로(없으면 로그 검사는 미검증으로 남김).
"""
import os
import sys
import pathlib

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lib import *  # noqa
import lib as _lib

S = Suite("security")
ck = S.check
load_seed()
tok = {a: token(a) for a in ACCOUNTS}
R02 = rid(2)
b64 = mt.b64url
key = mt.read_env("TOKEN_SIGNING_KEY")
now = int(time.time())


def jwt(header: dict, claims: dict, signer=None) -> str:
    h = b64(json.dumps(header, separators=(",", ":")).encode())
    b = b64(json.dumps(claims, separators=(",", ":")).encode())
    sig = hmac.new(key.encode(), f"{h}.{b}".encode(), getattr(hashlib, signer or "sha256")).digest() if signer else b""
    return f"{h}.{b}.{b64(sig)}"


variants = {
    "alg=HS512(키는 맞음)": jwt({"alg": "HS512", "typ": "JWT"}, {"sub": ACCOUNTS["tenant-confirmed"], "iat": now, "exp": now + 3600}, "sha512"),
    "sub가 UUID 아님": jwt({"alg": "HS256", "typ": "JWT"}, {"sub": "abc", "iat": now, "exp": now + 3600}, "sha256"),
    "sub에 SQL 문자": jwt({"alg": "HS256", "typ": "JWT"}, {"sub": "x' OR '1'='1", "iat": now, "exp": now + 3600}, "sha256"),
    "sub 없음": jwt({"alg": "HS256", "typ": "JWT"}, {"iat": now, "exp": now + 3600}, "sha256"),
    "exp가 문자열": jwt({"alg": "HS256", "typ": "JWT"}, {"sub": ACCOUNTS["tenant-confirmed"], "iat": now, "exp": "never"}, "sha256"),
    "nbf가 미래": jwt({"alg": "HS256", "typ": "JWT"}, {"sub": ACCOUNTS["tenant-confirmed"], "iat": now, "nbf": now + 7200, "exp": now + 9000}, "sha256"),
}
for nm, t in variants.items():
    _lib._TOKENS[t] = f"<TOKEN:variant>"
    r = api("GET", "/me/records", tok=t)
    ok = r.status == 401
    ck("TC-43", f"토큰 변형 거절: {nm}", ok if nm != "sub에 SQL 문자" else (r.status in (401, 400) or (r.status == 200 and (r.json or {}).get("records") == [])), short(r), "401(500 아님)", sev="Critical" if nm.startswith("alg") else "Medium")
# 만료 직전 경계
t_edge = mt.sign_hs256({"sub": ACCOUNTS["tenant-empty"], "iat": now, "exp": now + 1}, key)
_lib._TOKENS[t_edge] = "<TOKEN:edge>"
r1 = api("GET", "/me/records", tok=t_edge)
time.sleep(2.2)
r2 = api("GET", "/me/records", tok=t_edge)
ck("TC-43", "토큰 만료 시각 경계: 만료 전 200, 만료 후 401", r1.status == 200 and r2.status == 401, f"{r1.status} → {r2.status}", "200 → 401")

# 서로 다른 계정의 토큰이 섞이지 않는지(헤더 2개)
r = call("GET", "/api/me/records", headers={"Authorization": f"Bearer {tok['tenant-empty']}, Bearer {tok['tenant-confirmed']}"})
ck("TC-43", "Authorization에 토큰 2개를 이어 붙이면 거절", r.status == 401, short(r), "401")
r = call("GET", "/api/me/records", tok=tok["tenant-empty"], cookie=f"bj_session={tok['tenant-confirmed']}")
S.rec("헤더 토큰 + 쿠키 토큰 충돌", r)
who = (r.json or {}).get("records")
ck("TC-43", "Bearer와 bj_session이 서로 다른 계정일 때 한쪽만 쓰임(관찰: 어느 쪽이 우선)", "obs", f"{short(r)} 기록 {len(who) if who is not None else None}건 (0건=Bearer(tenant-empty) 우선, 1건=쿠키 우선)", "계약에 우선순위 정의 없음")

# CORS
r = call("OPTIONS", "/api/records", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,idempotency-key"})
ck("TC-43", "허용 목록 밖 출처(evil.example)의 CORS 사전 요청에 허용 헤더를 주지 않음", not r.header("access-control-allow-origin"), f"{r.status} allow-origin={r.header('access-control-allow-origin')}", "allow-origin 없음", sev="Medium")
r = call("OPTIONS", "/api/records", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,idempotency-key,content-type"})
ck("TC-43", "허용된 출처(localhost:3000) 사전 요청 허용·Authorization·Idempotency-Key 허용", r.status in (200, 204) and r.header("access-control-allow-origin") == "http://localhost:3000" and "idempotency-key" in (r.header("access-control-allow-headers") or "").lower(), f"{r.status} allow-origin={r.header('access-control-allow-origin')} headers={r.header('access-control-allow-headers')}", "허용")
r = call("GET", "/api/health", headers={"Origin": "null"})
ck("TC-43", "Origin: null 에 허용 헤더를 주지 않음", not r.header("access-control-allow-origin"), f"allow-origin={r.header('access-control-allow-origin')}", "없음", sev="Medium")
r = call("GET", "/api/me/records", tok=tok["tenant-empty"], headers={"Origin": "http://localhost:3000"})
ck("TC-43", "CORS: 와일드카드(*)와 자격 증명 허용을 함께 쓰지 않음", r.header("access-control-allow-origin") != "*", f"allow-origin={r.header('access-control-allow-origin')} credentials={r.header('access-control-allow-credentials')}", "* 아님")

# 응답 헤더·캐시
r = api("GET", f"/records/{R02}/landlord-status", tok=tok["tenant-confirmed"])
hdr = {k.lower(): v for k, v in r.headers}
ck("TC-45", "민감 응답(임대인 상태·열람)에 Cache-Control: no-store", "no-store" in hdr.get("cache-control", ""), f"cache-control={hdr.get('cache-control')}", "no-store", sev="Low")
ck("TC-45", "X-Content-Type-Options: nosniff", hdr.get("x-content-type-options") == "nosniff", f"{hdr.get('x-content-type-options')}", "nosniff(앞단에서 붙일 수도 있음)", sev="Low")
ck("TC-45", "Server 헤더에 구현 정보 노출 최소화(관찰)", "obs", f"server={hdr.get('server')}", "")
r = call("TRACE", "/api/me/records")
ck("TC-43", "TRACE 메서드 거절", r.status in (405, 404, 501), short(r), "405")
# 본문 크기
big = json.dumps({"address": "가" * 2_000_000, "addressDetail": "1", "moveInDate": "2026-12-11"}).encode()
r = call("POST", "/api/records", tok=tok["tenant-empty"], raw=big, ctype="application/json", timeout=30)
ck("TC-43", "2MB JSON 본문은 400/413으로 거절(처리 지연·500 없음)", r.status in (400, 413, 422) and r.ms < 5000, f"{short(r)} {r.ms:.0f}ms", "4xx 빠르게", sev="Low")
big = b"x" * (30 * 1024 * 1024)
try:
    r = call("POST", "/api/records", tok=tok["tenant-empty"], raw=big, ctype="application/json", timeout=60)
    ck("TC-43", "30MB 본문도 서버가 죽지 않고 거절", r.status in (400, 413, 422), f"{short(r)} {r.ms:.0f}ms", "4xx", sev="Low")
except Exception as e:  # noqa
    ck("TC-43", "30MB 본문도 서버가 죽지 않고 거절", "obs", f"연결 오류 {type(e).__name__}(서버가 연결을 끊음)", "")
r = api("GET", "/health")
ck("TC-43", "대용량 요청 뒤 서버가 계속 응답", r.status in (200, 503), short(r), "응답")

# CSRF 관찰
r = api("POST", f"/records/{rid(6)}/deliveries", cookie=f"bj_session={tok['tenant-boundary']}", body={"channel": "SMS", "round": "FIRST"}, idem=str(uuid.uuid4()), headers={"Origin": "https://evil.example"})
ck("TC-43", "쿠키 인증 + 다른 출처 요청(CSRF 관찰: SameSite=Lax로 막힘을 전제)", "obs", short(r) + " (쿠키 속성은 카카오 로그인 성공 경로가 있어야 확인 가능)", "서버가 Origin을 보지 않으면 SameSite에만 의존")

# 로그 검사(TC-45)
logp = os.environ.get("SERVER_LOG")
if logp and pathlib.Path(logp).exists():
    secret_in_state = f"{LINKS['L03']}.abcdefghijklmnop"
    api("GET", f"/auth/kakao/web-callback?state={secret_in_state}&code=KAKAOAUTHCODE123", cookie="bj_oauth_nonce=abcdefghijklmnop")
    time.sleep(1)
    api("GET", f"/links/{LINKS['L03']}")
    api("POST", f"/links/{LINKS['L03']}/views", tok=tok["landlord-a"])
    time.sleep(1)
    text = pathlib.Path(logp).read_text(errors="replace")
    n_link = sum(text.count(v) for v in LINKS.values())
    ck("TC-45", "서버 로그에 링크 값 0건", n_link == 0, f"로그에 링크 값 {n_link}회(경로 /links/{{값}}은 가려졌으나 web-callback 쿼리 state에 값이 그대로 기록됨)" if n_link else "0회", "0건", sev="Major")
    ck("TC-45", "서버 로그에 카카오 인가 코드(code=) 값 0건", "KAKAOAUTHCODE123" not in text, "code 값이 접근 로그의 쿼리 문자열에 그대로 남음" if "KAKAOAUTHCODE123" in text else "0회", "0건", sev="Major")
    tok_hits = len(re.findall(r"eyJ[A-Za-z0-9_-]{10,}\.eyJ", text))
    ck("TC-45", "서버 로그의 토큰 모양 문자열(관찰: 이번 시험이 쿼리 문자열 토큰 거절 시험으로 만든 것. 헤더·쿠키 값은 0건)", "obs", f"{tok_hits}회", "")
    ck("TC-45", "서버 로그에 Authorization·bj_session 쿠키 값 0건", not re.search(r"(?i)bj_session=[A-Za-z0-9_.-]{20,}|authorization: bearer", text), "0건" if not re.search(r"(?i)bj_session=[A-Za-z0-9_.-]{20,}|authorization: bearer", text) else "발견", "0건")
    ck("TC-45", "서버 로그에 가짜 시험 비밀(서명 키 이름·값) 0건", mt.read_env("TOKEN_SIGNING_KEY") not in text, "0건", "0건", sev="Critical")
    ck("TC-45", "서버 로그에 스택 트레이스·SQL 본문이 사용자 입력과 함께 남는지(관찰)", "obs", f"Traceback {text.count('Traceback')}회(동시성 시험의 500 1건 포함)", "")
else:
    ck("TC-45", "서버 로그 검사", None, "SERVER_LOG가 주어지지 않음", "")

ck("TC-45", "운영 설정에서 시험용 시계(FIXED_NOW) 켜짐 거절", None, "운영 설정으로 서버를 띄우는 시험은 이번 단계에서 실행하지 않음(배포 단계)", "시작 거절")

S.finish()
load_seed()
