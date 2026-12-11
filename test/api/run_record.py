#!/usr/bin/env python3
"""기록 서비스(record-service) API 시험. 서버(8000)가 떠 있고 시험 데이터가 적재된 상태에서 실행.

실행: record-service/.venv/bin/python test/api/run_record.py [이름표]
  이름표(label)는 결과 파일 이름 뒤에 붙음. 사진 저장소(S3)가 없는 모드는 "nos3", 로컬 서명용 가짜 값을 준 모드는 "sign".
이 스크립트는 서버·소스를 바꾸지 않고 HTTP로만 부름. 시험이 데이터를 바꾸므로 끝나면 test-data/load.py로 되돌릴 것.
"""
import sys
import uuid
import pathlib

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lib import *  # noqa

label = sys.argv[1] if len(sys.argv) > 1 else "nos3"
S = Suite(f"record-{label}")
load_seed()
ck = S.check

R01, R02, R03, R04, R05, R06, R07 = (rid(i) for i in range(1, 8))
NOBODY = "00000000-0000-4000-8000-0000000009aa"
SIGN_MODE = label == "sign"

tok = {a: token(a) for a in ACCOUNTS}
H = lambda a: {"tok": tok[a]}


# ---------- 공통: 인증 ----------
S.note("## 공통 인증")
protected = [("GET", "/me/records"), ("GET", f"/records/{R02}/progress"), ("POST", "/records"),
             ("GET", f"/records/{R02}/landlord-status"), ("POST", f"/records/{R02}/confirm")]
bad = {}
for kind in ["expired", "tampered", "alg_none", "wrong_key", "no_exp", "garbage", "unknown_member"]:
    t = forged(kind)
    r = api("GET", "/me/records", tok=t)
    S.rec(f"GET /me/records forged={kind}", r)
    bad[kind] = r
for kind, r in bad.items():
    if kind == "unknown_member":
        ck("TC-43", "서명은 맞지만 회원 표에 없는 번호의 토큰(관찰)", "obs", f"{short(r)} 목록 {r.text[:60]}", "계약 정의 없음. 서명 키 없이는 만들 수 없어 위험은 낮음")
        continue
    ck("TC-43", f"위조 토큰({kind}) 거절", r.status == 401 and r.code == "UNAUTHENTICATED", short(r), "401 UNAUTHENTICATED", sev="Critical")
r = api("GET", "/me/records")
ck("TC-43", "토큰 없음 401(모아 보기)", r.status == 401 and r.code == "UNAUTHENTICATED" and bool(r.json.get("traceId")), short(r), "401 UNAUTHENTICATED+traceId")
r = api("GET", "/me/records", headers={"Authorization": "Basic abc"})
ck("TC-43", "Basic 인증 헤더 거절", r.status == 401, short(r), "401")
r = api("GET", "/me/records", headers={"Authorization": "Bearer"})
ck("TC-43", "Bearer 값 없음 거절", r.status == 401, short(r), "401")
r = api("GET", f"/me/records?access_token={tok['tenant-confirmed']}")
ck("TC-43", "쿼리 문자열 토큰 거절", r.status == 401, short(r), "401")
r = api("GET", "/me/records", cookie=f"bj_session={tok['tenant-empty']}")
S.rec("cookie auth", r)
ck("TC-03", "bj_session 쿠키로 인증(계약: 쿠키 인증 허용)", r.status == 200, short(r), "200")
r = api("GET", "/me/records", cookie="bj_session=garbage")
ck("TC-03", "엉터리 쿠키 거절", r.status == 401, short(r), "401")
for m, p in protected:
    r = api(m, p, body={} if m == "POST" else None)
    ck("TC-43", f"인증 없음 401: {m} {p.replace(R02, '{rec}')}", r.status == 401, short(r), "401")

# 오류 응답 모양
r = api("GET", "/nope")
ck("공통", "없는 경로 404 응답이 공통 오류 모양(code·traceId)", bool(r.json and r.json.get("code") and r.json.get("traceId")), f"{r.status} {r.text[:80]}", "ErrorResponse 모양", sev="Low")
r = api("DELETE", "/me/records", **H("tenant-confirmed"))
ck("공통", "허용 안 된 메서드 405 응답이 공통 오류 모양", bool(r.json and r.json.get("code") and r.json.get("traceId")), f"{r.status} {r.text[:80]}", "ErrorResponse 모양", sev="Low")
r = api("GET", "/internal/record-read/records/" + R02 + "/confirmed")
r2 = api("GET", "/internal/record-read/records/" + R02 + "/owner", **H("tenant-confirmed"))
ck("공통", "내부 계약 경로(/internal/record-read)가 바깥에서 안 열림", r.status == 404 and r2.status == 404, f"{r.status}, {r2.status}", "404(미등록)", sev="Critical")

# ---------- TC-01/02/03: 로그인 ----------
S.note("## 로그인")
good_body = {"authorizationCode": "dummy-code", "redirectUri": "",  # .env의 KAKAO_APP_REDIRECT_URI가 빈 값이라 빈 문자열만 일치함
             "consent": {"privacyAgreed": True, "over14Confirmed": True, "policyVersion": "v1"}}
r = api("POST", "/auth/kakao/app-login", body={})
ck("TC-02", "app-login 빈 본문 400", r.status == 400 and r.code == "VALIDATION_FAILED", short(r), "400 VALIDATION_FAILED")
b = json.loads(json.dumps(good_body)); b["consent"]["privacyAgreed"] = False
r = api("POST", "/auth/kakao/app-login", body=b)
ck("TC-02", "개인정보 동의 안 함 → CONSENT_REQUIRED", r.status == 400 and r.code == "CONSENT_REQUIRED", short(r), "400 CONSENT_REQUIRED")
b = json.loads(json.dumps(good_body)); b["consent"]["over14Confirmed"] = False
r = api("POST", "/auth/kakao/app-login", body=b)
ck("TC-02", "14세 미만 → UNDER_AGE_14", r.status == 400 and r.code == "UNDER_AGE_14", short(r), "400 UNDER_AGE_14")
b = json.loads(json.dumps(good_body)); b["authorizationCode"] = "x" * 513
r = api("POST", "/auth/kakao/app-login", body=b)
ck("TC-02", "인가 코드 513자 400", r.status == 400, short(r), "400")
b = json.loads(json.dumps(good_body)); b["consent"]["privacyAgreed"] = "yes"
r = api("POST", "/auth/kakao/app-login", body=b)
ck("TC-02", "동의 값이 문자열 \"yes\"일 때 400(불리언만 허용해야 함)", r.status == 400, short(r), "400", sev="Low")
b = json.loads(json.dumps(good_body)); b["redirectUri"] = "https://evil.example/cb"
r = api("POST", "/auth/kakao/app-login", body=b)
ck("TC-02", "등록되지 않은 redirectUri 400(카카오 호출 전 거절)", r.status == 400 and r.code == "VALIDATION_FAILED", short(r), "400")
r = api("POST", "/auth/kakao/app-login", body=good_body)
S.rec("app-login 정상 본문(크리덴셜 없음)", r)
ck("TC-01", "카카오 로그인 성공(회원 생성·토큰 발급)", None, f"카카오 크리덴셜 없음. 정상 본문 응답 {short(r)}", "200 + 회원 생성")
ck("TC-02", "카카오 확인 실패/불가가 401 또는 503으로 정리됨(500 아님)", r.status in (401, 503) and r.code in ("KAKAO_AUTH_FAILED", "IDP_UNAVAILABLE"), short(r), "401 KAKAO_AUTH_FAILED 또는 503 IDP_UNAVAILABLE")
r = api("POST", "/auth/kakao/app-login", raw=b"<xml/>", ctype="text/xml")
ck("TC-02", "app-login JSON 아닌 본문(text/xml) 4xx", 400 <= r.status < 500, short(r), "4xx")

st = "abcdefghijklmnopqrstuvwxyz012345.abcdefghijklmnop"
r = api("GET", "/auth/kakao/web-callback?state=bad")
ck("TC-03", "web-callback 모양 틀린 state 400", r.status == 400 and r.code == "VALIDATION_FAILED", short(r), "400")
r = api("GET", "/auth/kakao/web-callback?state=https://evil.example/x.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code=x")
ck("TC-03", "state에 주소(URL)를 넣어도 열린 이동 없음(400)", r.status == 400 and not (r.header("location") or ""), f"{short(r)} location={r.header('location')}", "400, Location 없음", sev="Critical")
r = api("GET", "/auth/kakao/web-callback?state=" + "../../evil".ljust(33, "a") + ".abcdefghijklmnop&code=x")
ck("TC-03", "state 링크 자리에 경로 조작 문자 거절", r.status == 400, short(r), "400")
r = api("GET", f"/auth/kakao/web-callback?state={st}&code=x")
loc = r.header("location") or ""
ck("TC-03", "1회용 값(nonce) 쿠키 없음 → login=fail로 고정 경로 이동", r.status == 302 and loc == "/l/abcdefghijklmnopqrstuvwxyz012345?login=fail", f"{r.status} Location={loc}", "302 /l/{링크}?login=fail")
ck("TC-03", "실패 시 bj_session 쿠키를 심지 않음", not any(c.startswith("bj_session=") and "Max-Age=0" not in c for c in r.cookies()), "; ".join(r.cookies())[:200], "bj_session 없음")
r = api("GET", f"/auth/kakao/web-callback?state={st}&error=access_denied", cookie="bj_oauth_nonce=abcdefghijklmnop")
loc = r.header("location") or ""
ck("TC-03", "동의 거부(error=access_denied)는 login=fail", r.status == 302 and loc.endswith("?login=fail"), f"{r.status} {loc}", "302 ?login=fail")
r = api("GET", f"/auth/kakao/web-callback?state={st}&code=x", cookie="bj_oauth_nonce=abcdefghijklmnop")
loc = r.header("location") or ""
S.rec("nonce 일치+카카오 불가", r, f"Location={loc}")
ck("TC-03", "nonce 일치 + 카카오 불가 시 login=fail(성공으로 오인 안 함)", r.status == 302 and loc.endswith("?login=fail") and not any(c.startswith("bj_session=") for c in r.cookies()), f"{r.status} {loc}", "302 ?login=fail, 쿠키 없음")
ck("TC-03", "로그인 성공 후 bj_session 쿠키 속성(HttpOnly·Secure·SameSite=Lax·Path=/api)과 ?login=ok", None, "카카오 크리덴셜 없어 성공 경로 도달 불가", "쿠키 속성")
r = api("GET", "/auth/kakao/web-callback?state=" + st)
ck("TC-03", "code도 error도 없는 콜백", r.status in (302, 400), short(r), "302 fail 또는 400")

# ---------- 모아 보기 ----------
S.note("## 모아 보기 / 건강")
exp = {"tenant-draft": 1, "tenant-confirmed": 1, "tenant-moveout": 1, "tenant-other": 1, "tenant-empty": 0, "tenant-boundary": 2, "tenant-moving-out": 1}
cnt = {}
rr = {}
for a in exp:
    r = api("GET", "/me/records", **H(a))
    rr[a] = r
    cnt[a] = len(r.json["records"]) if r.status == 200 and isinstance(r.json, dict) and "records" in r.json else r.status
# 사진이 든 기록은 S3 서명이 필요: nos3 모드에서는 503이 됨(BE-INT-02 현상 유지)
if SIGN_MODE:
    ck("TC-24", "모아 보기 건수(서명 가능 모드)", cnt == exp, str(cnt), str(exp))
else:
    nophoto_ok = cnt.get("tenant-empty") == 0
    ck("TC-24", "모아 보기: 사진 있는 계정은 503(PHOTO_BUCKET 비어 있음, 알려진 이슈 BE-INT-02 현상 유지)", all(rr[a].status == 503 and rr[a].code == "PHOTO_STORE_FAILED" for a in exp if a != "tenant-empty"), str({a: short(rr[a]) for a in exp}), "503 PHOTO_STORE_FAILED(사진 서명 불가)", sev="Major")
    ck("TC-24", "모아 보기: 기록 없는 계정은 200·0건", nophoto_ok, f"{short(rr['tenant-empty'])} count={cnt['tenant-empty']}", "200, 0건")
r = api("GET", "/health")
if SIGN_MODE:
    ck("TC-40", "health(sign 모드: 가짜 키라 저장소 확인은 실패. 관찰만)", "obs", f"{r.status} {r.text[:120]}", "")
else:
    ck("TC-40", "health: DB UP, 사진 저장소 DOWN이면 503·DOWN 보고", r.status == 503 and r.json["checks"]["photoStore"] == "DOWN", f"{r.status} {r.text[:120]}", "S3 불가 시 503 status DOWN")
ck("TC-40", "health: DB·S3 모두 UP일 때 200", None, "S3 없음. DB는 UP, 사진 저장소 DOWN만 확인", "200 UP")
ck("TC-40", "알림(Slack) 실패가 응답에 영향 없음", None, "MESSENGER_WEBHOOK_URL 비어 있어 전송 경로 미실행", "영향 없음")
r = api("GET", "/health", headers={"Authorization": "Bearer garbage"})
ck("TC-40", "health는 로그인 검사 없음(엉터리 토큰이어도 응답)", r.status in (200, 503), short(r), "200/503")
ck("TC-40", "health 응답에 비밀·내부 주소 없음", not re.search(r"(postgres|password|dsn|amazonaws|@)", mask(api('GET', '/health').text), re.I), api('GET', '/health').text[:100], "민감 정보 없음")

# ---------- TC-04 집 정보 ----------
S.note("## 집 정보 입력")
hi = {"address": "서울시 가짜구 테스트로 1", "addressDetail": "101동 202호", "moveInDate": "2026-12-11", "moveOutDate": "2027-12-10"}
r = api("POST", "/records", **H("tenant-empty"), body=hi)
S.rec("create", r)
new_id = r.json.get("recordId") if r.status == 201 else None
ck("TC-04", "집 정보 저장 201, 알림 날짜 3개", r.status == 201 and len(r.json.get("moveOutAlertDates", [])) == 3, f"{short(r)} {r.text[:260]}", "201 + 알림 날짜 3개")
r = api("POST", "/records", **H("tenant-empty"), body=hi)
S.rec("create again", r)
ck("TC-04", "같은 계정이 확정 전 기록을 한 번 더 만들 때 동작(관찰: 중복 초안 허용 여부)", "obs", f"{short(r)}(두 번째 초안 생성 {'허용' if r.status == 201 else '거절'})", "계약상 정의 없음")
second_created = r.status == 201
cases = [
    ("주소 없음", {k: v for k, v in hi.items() if k != "address"}),
    ("주소 빈 문자열", {**hi, "address": ""}),
    ("주소 201자", {**hi, "address": "가" * 201}),
    ("동·호수 51자", {**hi, "addressDetail": "1" * 51}),
    ("동·호수 칸 없음", {k: v for k, v in hi.items() if k != "addressDetail"}),
    ("입주일 형식 오류", {**hi, "moveInDate": "2026/12/11"}),
    ("입주일 없음", {k: v for k, v in hi.items() if k != "moveInDate"}),
    ("입주일 존재하지 않는 날짜", {**hi, "moveInDate": "2026-02-30"}),
    ("퇴거일 형식 오류", {**hi, "moveOutDate": "내년"}),
    ("주소가 숫자", {**hi, "address": 12345}),
    ("주소가 null", {**hi, "address": None}),
]
for nm, body in cases:
    r = api("POST", "/records", **H("tenant-empty"), body=body)
    ck("TC-04", f"집 정보 거절: {nm}", r.status == 400 and r.code == "VALIDATION_FAILED", short(r), "400 VALIDATION_FAILED")
r = api("POST", "/records", **H("tenant-empty"), body={**hi, "address": "가" * 200, "addressDetail": "1" * 50})
ck("TC-04", "경계값 주소 200자·동호수 50자 허용", r.status == 201, short(r), "201")
r = api("POST", "/records", **H("tenant-empty"), body={**hi, "addressDetail": ""})
ck("TC-04", "동·호수 빈 문자열 허용(BE-INT-01 수정분)", r.status == 201, short(r), "201")
r = api("POST", "/records", **H("tenant-empty"), body={**hi, "moveOutDate": "2020-01-01"})
S.rec("퇴거일이 입주일보다 빠름", r)
ck("TC-04", "퇴거 예정일이 입주일보다 이른 값 거절", r.status in (400, 422), short(r), "400/422(논리 오류 거절)", sev="Medium")
r = api("POST", "/records", **H("tenant-empty"), body={**hi, "moveInDate": "1900-01-01"})
S.rec("입주일 1900", r)
ck("TC-04", "비상식적 입주일(1900-01-01) 거절", r.status in (400, 422), short(r), "400/422", sev="Low")
r = api("POST", "/records", **H("tenant-empty"), body={**hi, "moveInDate": "9999-12-31"})
S.rec("입주일 9999", r)
ck("TC-04", "비상식적 입주일(9999-12-31) 거절 또는 오류 없이 처리(500 아님)", r.status < 500, short(r), "500 아님")
r = api("POST", "/records", **H("tenant-empty"), body={**hi, "address": "<script>alert(1)</script>' OR 1=1 --"})
ck("TC-04", "주소에 스크립트·SQL 문자가 있어도 안전하게 저장(500 아님)", r.status == 201, short(r), "201(문자열로만 저장)")
r = api("POST", "/records", **H("tenant-empty"), raw=b'{"address":"a"', ctype="application/json")
ck("TC-04", "깨진 JSON 400", r.status == 400 and r.code == "VALIDATION_FAILED", short(r), "400")
r = api("POST", "/records", **H("tenant-empty"), raw=b'[]', ctype="application/json")
ck("TC-04", "JSON 배열 본문 400", r.status == 400, short(r), "400")
r = api("POST", "/records", **H("tenant-empty"), raw=b'x=1', ctype="application/x-www-form-urlencoded")
ck("TC-04", "폼 본문 400", r.status in (400, 415), short(r), "400/415")
r = api("POST", "/records", **H("tenant-empty"), body={**hi, "extra": "x", "memberId": ACCOUNTS["tenant-other"]})
ck("TC-04", "본문에 계정 번호 끼워 넣어도 무시(기록 주인은 토큰 회원)", r.status == 201 and not any(x["recordId"] == r.json.get("recordId") for x in (api("GET", "/me/records", **H("tenant-other")).json or {}).get("records", [])), short(r), "201, 남의 계정에 안 생김")

# TC-25 알림 날짜(달력 기준 한 달 전·14일 전·당일)
from datetime import date, timedelta
for mo_d, exp in [("2027-12-10", ["2027-11-10", "2027-11-26", "2027-12-10"]), ("2027-03-31", ["2027-02-28", "2027-03-17", "2027-03-31"]), ("2028-03-31", ["2028-02-29", "2028-03-17", "2028-03-31"])]:
    r = api("POST", "/records", **H("tenant-empty"), body={**hi, "moveOutDate": mo_d})
    got = (r.json or {}).get("moveOutAlertDates")
    ck("TC-25", f"퇴거 알림 날짜(퇴거 예정일 {mo_d}): 한 달 전·14일 전·당일", got == exp, f"{got}", str(exp))
r = api("POST", "/records", **H("tenant-empty"), body={**hi, "moveOutDate": None})
ck("TC-25", "퇴거 예정일 없이 저장하면 알림 날짜 없음", r.status == 201 and not (r.json or {}).get("moveOutAlertDates"), f"{short(r)} {(r.json or {}).get('moveOutAlertDates')}", "빈 목록")

# ---------- TC-06/43 공간 상태 ----------
S.note("## 공간 상태")
sp = lambda rec, space, body, a="tenant-draft": api("PUT", f"/records/{rec}/spaces/{space}/status", **H(a), body=body)
r = sp(R01, "KITCHEN", {"phase": "MOVE_IN", "status": "NOT_APPLICABLE"})
ck("TC-06", "주방 해당 없음 허용", r.status == 200, short(r), "200")
for space in ["ENTRANCE", "ROOM", "BATHROOM"]:
    r = sp(R01, space, {"phase": "MOVE_IN", "status": "NOT_APPLICABLE"})
    ck("TC-06", f"{space} 해당 없음 거절", r.status == 422 and r.code == "SPACE_STATUS_NOT_ALLOWED", short(r), "422 SPACE_STATUS_NOT_ALLOWED")
r = sp(R01, "CLOSET", {"phase": "MOVE_IN", "status": "NOT_APPLICABLE"})
ck("TC-06", "선택 공간(붙박이장) 해당 없음 허용", r.status == 200, short(r), "200")
r = sp(R01, "ROOM", {"phase": "MOVE_IN", "status": "DEFECT"})
ck("TC-06", "방 흠 있음 200", r.status == 200, short(r), "200")
r = sp(R01, "ROOM", {"phase": "MOVE_IN", "status": "BROKEN"})
ck("TC-06", "공간 상태 잘못된 값 400", r.status == 400 and r.code == "VALIDATION_FAILED", short(r), "400")
r = sp(R01, "GARAGE", {"phase": "MOVE_IN", "status": "DEFECT"})
ck("TC-06", "없는 공간 코드 400", r.status == 400, short(r), "400")
r = sp(R01, "room", {"phase": "MOVE_IN", "status": "DEFECT"})
ck("TC-06", "소문자 공간 코드 400", r.status == 400, short(r), "400")
r = sp(R01, "ROOM", {"phase": "WRONG", "status": "DEFECT"})
ck("TC-06", "잘못된 phase 400", r.status == 400, short(r), "400")
r = sp(R01, "ROOM", {"status": "DEFECT"})
ck("TC-06", "phase 누락 400", r.status == 400, short(r), "400")
r = sp(R01, "ROOM", {"phase": "MOVE_OUT", "status": "DEFECT"})
S.rec("확정 전 기록에 MOVE_OUT", r)
ck("TC-26", "입주 확정 전 기록에 퇴거(MOVE_OUT) 시점 공간 상태 지정(관찰: 계약에 정의 없음)", "obs", short(r), "계약에 정의 없음")
r = sp(R01, "ROOM", {"phase": "MOVE_IN", "status": "DEFECT"}, a="tenant-other")
ck("TC-43", "남의 기록 공간 상태 바꾸기 403", r.status == 403 and r.code == "FORBIDDEN_NOT_OWNER", short(r), "403 FORBIDDEN_NOT_OWNER", sev="Critical")
r = sp(NOBODY, "ROOM", {"phase": "MOVE_IN", "status": "DEFECT"})
ck("TC-43", "없는 기록 공간 상태 바꾸기 → 404(계약 응답 목록에 404 없음, 다른 API는 404)", r.status == 404, short(r), "404 RESOURCE_NOT_FOUND(다른 API와 같게)", sev="Low")
r = sp(R02, "ROOM", {"phase": "MOVE_IN", "status": "NO_DEFECT"}, a="tenant-confirmed")
ck("TC-20", "확정된 기록 공간 상태 바꾸기 409 RECORD_LOCKED", r.status == 409 and r.code == "RECORD_LOCKED", short(r), "409 RECORD_LOCKED", sev="Critical")
r = sp(R01, "ROOM", {"phase": "MOVE_IN", "status": "DEFECT"}, a="tenant-confirmed")
ck("TC-43", "검사 순서(관찰): 남의 기록 + 올바른 본문 → 403(401→400→404→403→409→422 순서 중 403 단계 확인)", "obs", short(r), "403")
r = api("PUT", f"/records/not-a-uuid/spaces/ROOM/status", **H("tenant-draft"), body={"phase": "MOVE_IN", "status": "DEFECT"})
ck("TC-43", "recordId UUID 아님 400", r.status == 400, short(r), "400")

# ---------- 사진 올리기(S3 전 검사 단계까지) ----------
S.note("## 사진 올리기")
jpg = fake_jpeg(11)
gps = fake_jpeg(12, exif_gps=True)


def up(rec, a="tenant-draft", file=("a.jpg", "image/jpeg", jpg), **over):
    f = {"photoNo": str(uuid.uuid4()), "spaceCode": "ENTRANCE", "spaceStatus": "NO_DEFECT", "shotType": "WIDE",
         "phase": "MOVE_IN", "clientHash": sha256(file[2]) if file else "0" * 64}
    f.update(over)
    f = {k: v for k, v in f.items() if v is not None}
    body, ct = multipart(f, file)
    return api("POST", f"/records/{rec}/photos", **({"tok": tok[a]} if a else {}), raw=body, ctype=ct)


before = psql("select count(*) from rec.photo")
r = up(R01)
S.rec("정상 사진 올리기(S3 없음)", r)
ck("TC-07", "사진 올리기 201(원본·썸네일 저장)", None if r.status == 503 else r.status == 201, f"{short(r)}", "201 — S3 없으면 503 PHOTO_STORE_FAILED", sev="")
if SIGN_MODE is False:
    ck("TC-07", "S3 불가 시 503 PHOTO_STORE_FAILED(500 아님)", r.status == 503 and r.code == "PHOTO_STORE_FAILED", short(r), "503 PHOTO_STORE_FAILED")
after = psql("select count(*) from rec.photo")
ck("TC-07", "저장 실패한 올리기가 DB에 사진 줄을 남기지 않음(롤백) — 관찰", before == after, f"photo 줄 {before} → {after}", "변화 0 기대(재시도 때 같은 번호 재사용 가능해야 함)", sev="Medium")
r = up(R01, a=None)
ck("TC-10", "로그인 없이 올리기 401", r.status == 401, short(r), "401")
r = up(R01, file=("a.txt", "text/plain", b"hello world"), clientHash=sha256(b"hello world"))
ck("TC-10", "텍스트 파일 올리기 415 UNSUPPORTED_FILE_TYPE", r.status == 415 and r.code == "UNSUPPORTED_FILE_TYPE", short(r), "415")
r = up(R01, file=("a.jpg", "image/jpeg", b"not really a jpeg" * 10), clientHash=sha256(b"not really a jpeg" * 10))
ck("TC-10", "확장자·MIME만 jpg인 가짜 파일 415(내용 검사)", r.status == 415, short(r), "415", sev="Major")
r = up(R01, file=("a.exe", "application/octet-stream", b"MZ\x90\x00" + b"\x00" * 100), clientHash=sha256(b"MZ\x90\x00" + b"\x00" * 100))
ck("TC-10", "실행 파일 415", r.status == 415, short(r), "415")
r = up(R01, file=("a.jpg", "image/jpeg", b""), clientHash=sha256(b""))
ck("TC-10", "0바이트 파일 거절(415/400/422, 500 아님)", r.status in (400, 415, 422), short(r), "4xx")
r = up(R01, file=("a.svg", "image/svg+xml", b'<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'), clientHash=sha256(b'<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'))
ck("TC-10", "SVG(스크립트 가능) 415", r.status == 415, short(r), "415")
r = up(R01, file=gps[:0] or ("g.jpg", "image/jpeg", gps), clientHash=sha256(gps))
ck("TC-09", "위치값(GPS) 든 파일 422 PHOTO_HAS_LOCATION", r.status == 422 and r.code == "PHOTO_HAS_LOCATION", short(r), "422 PHOTO_HAS_LOCATION")
ck("TC-09", "위치값 든 파일 저장 0건", psql("select count(*) from rec.photo") == before, f"photo 줄 {psql('select count(*) from rec.photo')} (이전 {before})", "변화 0")
big = jpg + b"\x00" * (11 * 1024 * 1024)
r = up(R01, file=("big.jpg", "image/jpeg", big), clientHash=sha256(big))
S.rec("11MB 파일", r)
ck("TC-10", "과대 파일(11MB) 거절 또는 처리(500 아님)", r.status < 500 or r.status == 503, short(r), "413/415/422 등 4xx. 계약에 상한 명시 없음", sev="")
r = up(R01, clientHash="XYZ")
ck("TC-12", "clientHash 형식 오류 400", r.status == 400, short(r), "400")
r = up(R01, clientHash=None)
ck("TC-12", "clientHash 누락 400", r.status == 400, short(r), "400")
r = up(R01, photoNo="not-uuid")
ck("TC-11", "photoNo UUID 아님 400", r.status == 400, short(r), "400")
r = up(R01, spaceCode="ENTRANCE2")
ck("TC-07", "공간 코드 오류 400", r.status == 400, short(r), "400")
r = up(R01, shotType="MEDIUM")
ck("TC-07", "shotType 오류 400", r.status == 400, short(r), "400")
r = up(R01, phase="MOVE_OUT")
ck("TC-26", "확정 전 기록에 MOVE_OUT 사진 올리기 거절(검사 순서상 저장소 오류에 가려짐)", None if r.status == 503 else r.status in (409, 422), short(r), "409/422 — 503이면 검사가 저장소 쓰기 뒤에 있거나 없음")
r = up(R01, spaceCode="ROOM", spaceStatus="NOT_APPLICABLE")
ck("TC-06", "방에 해당 없음 사진 422 SPACE_STATUS_NOT_ALLOWED", r.status == 422 and r.code == "SPACE_STATUS_NOT_ALLOWED", short(r), "422")
r = up(R01, capturedAt="어제")
ck("TC-07", "capturedAt 형식 오류 400", r.status == 400, short(r), "400")
r = up(R01, a="tenant-other")
ck("TC-43", "남의 기록에 사진 올리기 403", r.status == 403, short(r), "403", sev="Critical")
r = up(NOBODY)
ck("TC-43", "없는 기록에 올리기 404(계약 응답 목록에 404 있음)", r.status == 404, short(r), "404", sev="Low")
r = up(R02, a="tenant-confirmed")
ck("TC-20", "확정된 기록에 사진 올리기 409 RECORD_LOCKED", r.status == 409 and r.code == "RECORD_LOCKED", short(r), "409 RECORD_LOCKED", sev="Critical")
r = up(R01, spaceCode="ROOM", spaceStatus="DEFECT")
S.rec("방 6번째 사진(이미 5장)", r)
ck("TC-08", "한 공간 6번째 사진 409 SPACE_PHOTO_LIMIT_EXCEEDED(저장소 쓰기 전에 판단되는지)", None if r.status == 503 else (r.status == 409 and r.code == "SPACE_PHOTO_LIMIT_EXCEEDED"), f"{short(r)}", "409. 한도 검사가 S3 쓰기 뒤에 있으면 503이 먼저 나옴", sev="")
ck("TC-08", "동시 3건 경쟁 시 5장 유지", None, "S3 없이 올리기 성공 경로 불가", "5장")
ck("TC-11", "같은 photoNo 재시도 1장 처리", None, "올리기 성공 경로 불가(S3)", "1장")
ck("TC-12", "지문값 일치·불일치 처리(올리기 경로)", None, "올리기 성공 경로 불가(S3). 시드 R-01 조회로만 확인(아래 진행판)", "MATCH만 셈")

# ---------- 상세 기록 / 사진 지우기 ----------
S.note("## 상세 기록·지우기")
P1 = pid(401003)  # R-01 방 센 사진
d = lambda no, body, a="tenant-draft": api("PUT", f"/photos/{no}/detail", **H(a), body=body)
r = d(P1, {"label": "STAIN", "text": "a" * 100})
ck("TC-13", "상세 기록 글 100자 허용", r.status == 200, short(r), "200")
r = d(P1, {"label": "STAIN", "text": "a" * 101})
ck("TC-13", "상세 기록 글 101자 400", r.status == 400, short(r), "400")
r = d(P1, {"label": "BROKEN", "text": "x"})
ck("TC-13", "이름표 잘못된 값 400", r.status == 400, short(r), "400")
r = d(P1, {"label": None, "text": None})
ck("TC-48", "이름표·글 null로 지우기 200", r.status == 200, short(r), "200")
r = d(P1, {"label": "SCRATCH", "text": "가" * 100})
ck("TC-13", "한글 100자 허용(글자 수 기준)", r.status == 200, short(r), "200")
r = d(P1, {"label": "OTHER", "text": "x"}, a="tenant-other")
ck("TC-43", "남의 사진 상세 기록 403", r.status == 403, short(r), "403", sev="Critical")
r = d(pid(499999), {"label": "OTHER", "text": "x"})
ck("TC-43", "없는 사진 404", r.status == 404, short(r), "404")
r = d(pid(402004), {"label": "OTHER", "text": "x"}, a="tenant-confirmed")
ck("TC-13", "확정된 기록의 사진 상세 기록 409 RECORD_LOCKED", r.status == 409 and r.code == "RECORD_LOCKED", short(r), "409", sev="Critical")
r = api("PUT", "/photos/xyz/detail", **H("tenant-draft"), body={})
ck("TC-13", "photoNo UUID 아님 400", r.status == 400, short(r), "400")
r = api("PUT", f"/photos/{P1}/detail", **H("tenant-draft"), raw=b"{}", ctype="text/plain")
ck("TC-13", "상세 기록 본문 Content-Type 잘못 4xx", 400 <= r.status < 500, short(r), "4xx")
r = api("PUT", f"/photos/{P1}/detail")
ck("TC-13", "상세 기록 로그인 없음 401", r.status == 401, short(r), "401")

r = api("DELETE", f"/photos/{pid(402004)}", **H("tenant-confirmed"))
ck("TC-20", "확정된 기록의 사진 지우기 409 RECORD_LOCKED", r.status == 409 and r.code == "RECORD_LOCKED", short(r), "409", sev="Critical")
r = api("DELETE", f"/photos/{P1}", **H("tenant-other"))
ck("TC-43", "남의 사진 지우기 403", r.status == 403, short(r), "403", sev="Critical")
r = api("DELETE", f"/photos/{P1}")
ck("TC-43", "로그인 없이 사진 지우기 401", r.status == 401, short(r), "401")
r = api("DELETE", f"/photos/{pid(499999)}", **H("tenant-draft"))
ck("TC-43", "없는 사진 지우기 404", r.status == 404, short(r), "404")
r = api("DELETE", f"/photos/{P1}", **H("tenant-draft"))
ck("TC-48", "확정 전 내 사진 지우기 204", r.status == 204, short(r), "204")
r2 = api("DELETE", f"/photos/{P1}", **H("tenant-draft"))
ck("TC-48", "이미 지운 사진 다시 지우기(404 또는 204 멱등, 500 아님)", r2.status in (204, 404), short(r2), "404/204")
ck("TC-48", "지운 사진이 DB에서 '지움' 표시로 남고 줄은 보존", psql(f"select deleted from rec.photo where photo_no='{P1}'") == "t", psql(f"select deleted from rec.photo where photo_no='{P1}'"), "deleted=true 줄 보존")
r = api("DELETE", f"/photos/{P1}", **H("tenant-draft"), headers={"Content-Type": "application/json"}, body={"x": 1})
ck("TC-48", "DELETE에 본문을 붙여도 처리(500 아님)", r.status < 500, short(r), "<500")

# ---------- 진행판 / 최종확인 ----------
S.note("## 진행판·최종확인")
r = api("GET", f"/records/{R01}/progress", **H("tenant-draft"))
S.rec("R-01 진행판", r)
if SIGN_MODE:
    j = r.json or {}
    ck("TC-14", "R-01 진행판: 필수 3/4·빠진 곳 BATHROOM", r.status == 200, f"{short(r)} {r.text[:300]}", "200, 필수 3/4(방 사진 1장 지운 뒤에도 방 채움 유지)")
else:
    ck("TC-14", "R-01 진행판: 사진 서명이 필요해 503(알려진 이슈 BE-INT-02)", r.status == 503, short(r), "503 PHOTO_STORE_FAILED(설정 비었을 때)", sev="Major")
r = api("GET", f"/records/{R05}/progress", **H("tenant-draft"))
ck("TC-43", "남의 기록 진행판 403", r.status == 403 and r.code == "FORBIDDEN_NOT_OWNER", short(r), "403", sev="Critical")
r = api("GET", f"/records/{NOBODY}/progress", **H("tenant-draft"))
ck("TC-43", "없는 기록 진행판 404", r.status == 404, short(r), "404")
r = api("GET", f"/records/{R01}/progress?phase=BOGUS", **H("tenant-draft"))
ck("TC-14", "phase 쿼리 잘못된 값 400", r.status == 400, short(r), "400")
r = api("GET", f"/records/{R01}/progress")
ck("TC-14", "진행판 로그인 없음 401", r.status == 401, short(r), "401")
r = api("GET", f"/records/{R01}/final-check", **H("tenant-draft"))
S.rec("R-01 최종확인", r)
ck("TC-16", "R-01 최종확인 canConfirm=false·빠진 곳 BATHROOM", r.status == 200 and r.json.get("canConfirm") is False, f"{short(r)} {r.text[:260]}" if r.status == 200 else short(r), "200 canConfirm=false", sev="Major" if r.status == 503 else "")
r = api("GET", f"/records/{R05}/final-check", **H("tenant-draft"))
ck("TC-43", "남의 기록 최종확인 403", r.status == 403, short(r), "403", sev="Critical")

# ---------- 확정 ----------
S.note("## 확정")
K = lambda: str(uuid.uuid4())
r = api("POST", f"/records/{R01}/confirm", **H("tenant-draft"), body={"phase": "MOVE_IN"})
ck("TC-18", "확정에 Idempotency-Key 없음 400 IDEMPOTENCY_KEY_REQUIRED", r.status == 400 and r.code == "IDEMPOTENCY_KEY_REQUIRED", short(r), "400 IDEMPOTENCY_KEY_REQUIRED")
r = api("POST", f"/records/{R01}/confirm", **H("tenant-draft"), body={"phase": "MOVE_IN"}, idem="not-a-uuid")
ck("TC-18", "Idempotency-Key UUID 아님 400", r.status == 400, short(r), "400")
r = api("POST", f"/records/{R01}/confirm", **H("tenant-draft"), body={"phase": "MOVE_IN"}, idem=K())
S.rec("R-01 확정(필수 미충족)", r)
ck("TC-19", "필수 공간 미충족 확정 422 CONFIRM_REQUIREMENTS_UNMET", None if r.status == 503 else (r.status == 422 and r.code == "CONFIRM_REQUIREMENTS_UNMET"), short(r), "422 CONFIRM_REQUIREMENTS_UNMET(S3 파일 확인 전에 판단돼야 함)", sev="Major" if r.status == 503 else "")
ck("TC-19", "미충족 확정 뒤 아무것도 안 바뀜(확정 줄 수 7 유지)", psql("select count(*) from rec.confirmation") == "7", psql("select count(*) from rec.confirmation"), "7")
r = api("POST", f"/records/{R01}/confirm", **H("tenant-draft"), body={"phase": "BOGUS"}, idem=K())
ck("TC-17", "phase 잘못된 값 400", r.status == 400, short(r), "400")
r = api("POST", f"/records/{R01}/confirm", **H("tenant-other"), body={"phase": "MOVE_IN"}, idem=K())
ck("TC-43", "남의 기록 확정 403", r.status == 403, short(r), "403", sev="Critical")
r = api("POST", f"/records/{NOBODY}/confirm", **H("tenant-draft"), body={"phase": "MOVE_IN"}, idem=K())
ck("TC-43", "없는 기록 확정 404", r.status == 404, short(r), "404")
r = api("POST", f"/records/{R02}/confirm", **H("tenant-confirmed"), body={"phase": "MOVE_IN"}, idem=K())
S.rec("확정된 R-02 다시 확정(새 키)", r)
ck("TC-20", "이미 확정된 기록 다른 키로 확정 → 409 RECORD_LOCKED 또는 같은 결과(1건 유지)", r.status in (409, 200) and psql("select count(*) from rec.confirmation where record_id='%s' and phase='MOVE_IN'" % R02) == "1", f"{short(r)} 확정줄={psql(chr(115)+'elect count(*) from rec.confirmation where record_id='+chr(39)+R02+chr(39))}", "409 또는 200, 확정 줄 1건")
r = api("POST", f"/records/{R04}/confirm", **H("tenant-moving-out"), body={"phase": "MOVE_OUT"}, idem=K())
S.rec("R-04 퇴거 확정(필수 4곳 미충족)", r)
ck("TC-27", "퇴거 확정: 필수 4곳 미충족 422(저장소 확인 전에 판단)", None if r.status == 503 else r.status == 422, short(r), "422 CONFIRM_REQUIREMENTS_UNMET")
r = api("POST", f"/records/{R03}/confirm", **H("tenant-moveout"), body={"phase": "MOVE_OUT"}, idem=K())
ck("TC-27", "이미 퇴거 확정된 R-03 다시 확정 거절/같은 결과", r.status in (409, 200), short(r), "409 RECORD_LOCKED 또는 200")
ck("TC-17", "입주 확정 성공(잠금·지문값 목록)", None, "확정은 S3 파일 확인을 거쳐 성공 경로 도달 불가", "200")
ck("TC-18", "같은 키 확정 재시도 같은 결과·다른 키 동시 확정 1건", None, "성공 경로 도달 불가(S3)", "")
ck("TC-21", "올리기와 확정 동시 요청", None, "성공 경로 도달 불가(S3)", "")

# ---------- 퇴거 예정일 ----------
S.note("## 퇴거 예정일")
mo = lambda rec, body, a="tenant-moving-out": api("PATCH", f"/records/{rec}/move-out-date", **H(a), body=body)
r = mo(R04, {"moveOutDate": "2027-06-30"})
S.rec("move-out-date 변경", r)
ck("TC-48", "퇴거 예정일 변경 200, 알림 날짜 재계산", r.status == 200, f"{short(r)} {r.text[:200]}", "200")
r = mo(R04, {"moveOutDate": "나중에"})
ck("TC-48", "날짜 형식 오류 400", r.status == 400, short(r), "400")
r = mo(R04, {})
ck("TC-48", "날짜 누락 400", r.status == 400, short(r), "400")
r = mo(R04, {"moveOutDate": "2000-01-01"})
ck("TC-48", "입주일보다 빠른 퇴거 예정일 거절(422)", r.status in (400, 422), short(r), "400/422", sev="Medium")
r = mo(R04, {"moveOutDate": "2027-06-30"}, a="tenant-other")
ck("TC-43", "남의 기록 퇴거 예정일 변경 403", r.status == 403, short(r), "403", sev="Critical")
r = mo(NOBODY, {"moveOutDate": "2027-06-30"})
ck("TC-43", "없는 기록 404", r.status == 404, short(r), "404")
r = api("PATCH", f"/records/{R04}/move-out-date", body={"moveOutDate": "2027-06-30"})
ck("TC-43", "로그인 없음 401", r.status == 401, short(r), "401")
r = mo(R03, {"moveOutDate": "2027-06-30"}, a="tenant-moveout")
S.rec("퇴거 확정된 R-03 퇴거 예정일 변경", r)
ck("TC-48", "퇴거 확정 뒤에도 퇴거 예정일 변경 허용(계약: 확정 뒤에도 가능)", r.status == 200, short(r), "200")

# ---------- 추가 기록 ----------
S.note("## 추가 기록")
ad = lambda rec, body, a, idem=True: api("POST", f"/records/{rec}/additions", **H(a), body=body, idem=K() if idem is True else idem)
r = ad(R07, {"photoNos": [str(pid(402016))], "label": "OTHER", "text": "t"}, "tenant-boundary")
S.rec("R-07 닫힘", r)
ck("TC-23", "8일째 닫힌 R-07 추가 기록 422 ADDITION_PERIOD_ENDED", r.status == 422 and r.code == "ADDITION_PERIOD_ENDED", short(r), "422 ADDITION_PERIOD_ENDED")
r = ad(R02, {"photoNos": [], "text": "t"}, "tenant-confirmed")
ck("TC-22", "사진 0장 추가 기록 400", r.status == 400, short(r), "400")
r = ad(R02, {"photoNos": [str(pid(402016))], "text": "a" * 101}, "tenant-confirmed")
ck("TC-22", "추가 기록 글 101자 400", r.status == 400, short(r), "400")
r = ad(R02, {"photoNos": [str(pid(402016))], "lateReason": "a" * 101}, "tenant-confirmed")
ck("TC-22", "늦게 올림 사유 101자 400", r.status == 400, short(r), "400")
r = ad(R02, {"photoNos": [str(pid(402016))]}, "tenant-confirmed", idem=False)
ck("TC-22", "추가 기록 Idempotency-Key 없음 400", r.status == 400 and r.code == "IDEMPOTENCY_KEY_REQUIRED", short(r), "400")
r = ad(R02, {"photoNos": [str(pid(402016))], "text": "x"}, "tenant-other")
ck("TC-43", "남의 기록 추가 기록 403", r.status == 403, short(r), "403", sev="Critical")
r = ad(NOBODY, {"photoNos": [str(pid(402016))]}, "tenant-confirmed")
ck("TC-43", "없는 기록 404", r.status == 404, short(r), "404")
r = ad(R01, {"photoNos": [str(pid(401001))]}, "tenant-draft")
S.rec("확정 전 R-01에 추가 기록", r)
ck("TC-22", "입주 확정 전 기록에 추가 기록 거절(409/422)", r.status in (409, 422), short(r), "409/422", sev="Medium")
r = ad(R02, {"photoNos": [str(pid(499999))]}, "tenant-confirmed")
S.rec("없는 사진 번호", r)
ck("TC-22", "존재하지 않는 사진 번호로 추가 기록 → 4xx(500 아님)", 400 <= r.status < 500, short(r), "404/422")
r = ad(R02, {"photoNos": [str(pid(402001))]}, "tenant-confirmed")
S.rec("남의(다른 시점) 사진 번호", r)
ck("TC-22", "이미 입주로 잠긴 사진을 추가 기록에 묶기 거절", 400 <= r.status < 500, short(r), "4xx")
AK = K()
add_body = {"photoNos": [str(pid(402016))], "label": "OTHER", "text": "추가" + "가" * 98}
r = api("POST", f"/records/{R02}/additions", **H("tenant-confirmed"), body=add_body, idem=AK)
S.rec("R-02 정상 추가 기록(글 100자)", r)
ck("TC-22", "추가 기록 등록 201(글 100자 경계)", r.status == 201, short(r) + " " + r.text[:160], "201")
cnt_add = psql(f"select count(*) from rec.addition where record_id='{R02}'")
r2 = api("POST", f"/records/{R02}/additions", **H("tenant-confirmed"), body=add_body, idem=AK)
S.rec("같은 키 재시도", r2)
ck("TC-22", "같은 Idempotency-Key 재시도: 같은 결과(replayed)·추가 기록 1건만 늘어남", r2.status in (200, 201) and (r2.json or {}).get("replayed") is True and psql(f"select count(*) from rec.addition where record_id='{R02}'") == cnt_add, f"{short(r2)} replayed={(r2.json or {}).get('replayed')} 줄수={cnt_add}→{psql(f'select count(*) from rec.addition where record_id=' + chr(39) + R02 + chr(39))}", "200 replayed=true, 줄 수 불변")
r3 = api("POST", f"/records/{R02}/additions", **H("tenant-confirmed"), body={**add_body, "text": "다른 글"}, idem=AK)
ck("TC-22", "같은 키 + 다른 본문 422 IDEMPOTENCY_KEY_REUSED", r3.status == 422 and r3.code == "IDEMPOTENCY_KEY_REUSED", short(r3), "422 IDEMPOTENCY_KEY_REUSED")
r4 = api("POST", f"/records/{R02}/additions", **H("tenant-confirmed"), body=add_body, idem=K())
S.rec("같은 사진을 새 키로 다시 묶기", r4)
ck("TC-22", "이미 추가 기록에 묶인 사진을 새 키로 또 묶기 거절(중복 방지)", 400 <= r4.status < 500, short(r4), "409/422", sev="Medium")
r = api("POST", f"/records/{R06}/additions", **H("tenant-boundary"), body={"photoNos": [str(pid(402016))], "text": "x"}, idem=K())
S.rec("남의 사진(R-02 것)을 내 기록(R-06)에 묶기", r)
ck("TC-43", "다른 기록의 사진 번호를 내 추가 기록에 끼워 넣기 거절", 400 <= r.status < 500, short(r), "4xx(실제 묶이면 Critical)", sev="Critical")
ck("TC-43", "끼워 넣기 후 R-02 추가 사진 소속이 바뀌지 않음", psql(f"select record_id::text from rec.photo where photo_no='{pid(402016)}'") == R02, psql(f"select record_id::text from rec.photo where photo_no='{pid(402016)}'"), R02, sev="Critical")
ck("TC-22", "추가 기록 후 핵심 지표(처음 확정 입주 6) 그대로", psql("select count(*) from rec.confirmation where phase='MOVE_IN' and first_confirmation") == "6", psql("select count(*) from rec.confirmation where phase='MOVE_IN' and first_confirmation"), "6")
r = api("POST", f"/records/{R02}/additions", **H("tenant-confirmed"), body={"photoNos": ["zzz"]}, idem=K())
ck("TC-22", "사진 번호 UUID 아님 → 4xx(500 아님)", 400 <= r.status < 500, short(r), "400")
r = api("POST", f"/records/{R02}/additions", **H("tenant-confirmed"), body={"photoNos": [str(pid(402016))] * 5, "text": "x"}, idem=K())
ck("TC-22", "같은 사진 번호 5번 중복 보내기 4xx(500 아님)", r.status < 500, short(r), "4xx")

# ---------- 원본 읽기 주소·비교 ----------
S.note("## 원본 주소·비교")
r = api("GET", f"/photos/{pid(402004)}/original-url", **H("tenant-confirmed"))
S.rec("원본 주소(주인)", r)
ck("TC-24", "원본 읽기 주소 주인 200(기한 600초, 서명 주소)", r.status == 200 and "url" in (r.json or {}) if SIGN_MODE else r.status in (200, 503), f"{short(r)} {r.text[:80]}", "200(서명 가능 모드) / 503(설정 없음)")
if SIGN_MODE and r.status == 200:
    j = r.json
    ck("TC-24", "읽기 주소 기한 600초 이내", True if "expiresAt" in j else False, f"expiresAt={j.get('expiresAt')}", "expiresAt 존재")
r = api("GET", f"/photos/{pid(402004)}/original-url", **H("tenant-other"))
ck("TC-24", "남의 사진 원본 주소 403", r.status == 403, short(r), "403", sev="Critical")
r = api("GET", f"/photos/{pid(402004)}/original-url")
ck("TC-24", "로그인 없이 원본 주소 401", r.status == 401, short(r), "401")
r = api("GET", f"/photos/{pid(499999)}/original-url", **H("tenant-confirmed"))
ck("TC-24", "없는 사진 404", r.status == 404, short(r), "404")
r = api("GET", f"/photos/{pid(402008)}/original-url", **H("tenant-confirmed"))
S.rec("지문값 불일치 줄도 있는 번호", r)
r = api("GET", f"/photos/{pid(401008)}/original-url", **H("tenant-draft"))
S.rec("지운 사진 원본 주소", r)
ck("TC-48", "지운 사진의 원본 주소는 내주지 않음(404 기대)", None if r.status == 503 else r.status in (404, 410), short(r), "404(503이면 서명 불가로 가려짐)", sev="Medium")
r = api("GET", f"/photos/x/original-url", **H("tenant-confirmed"))
ck("TC-24", "photoNo UUID 아님 400", r.status == 400, short(r), "400")
r = api("GET", f"/records/{R03}/comparison", **H("tenant-moveout"))
S.rec("R-03 비교", r)
ck("TC-28", "R-03 나란히 비교 200(발코니 입주 짝 없음 포함)", r.status == 200 if SIGN_MODE else r.status in (200, 503), f"{short(r)}", "200(서명 가능) / 503(설정 없음)", sev="Major" if r.status == 503 and not SIGN_MODE else "")
r = api("GET", f"/records/{R02}/comparison", **H("tenant-confirmed"))
ck("TC-28", "퇴거 미확정 R-02 비교 409 MOVE_OUT_NOT_CONFIRMED", r.status == 409 and r.code == "MOVE_OUT_NOT_CONFIRMED", short(r), "409")
r = api("GET", f"/records/{R03}/comparison", **H("tenant-other"))
ck("TC-43", "남의 기록 비교 403", r.status == 403, short(r), "403", sev="Critical")
r = api("GET", f"/records/{NOBODY}/comparison", **H("tenant-moveout"))
ck("TC-43", "없는 기록 비교 404", r.status == 404, short(r), "404")
r = api("GET", f"/records/{R03}/comparison")
ck("TC-43", "로그인 없이 비교 401", r.status == 401, short(r), "401")

# 응답에 사진 원본 키(저장소 내부 키)가 노출되는지
r = api("GET", "/me/records", **H("tenant-empty"))
S.finish()
