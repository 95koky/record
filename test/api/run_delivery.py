#!/usr/bin/env python3
"""전달확인 서비스(delivery-service) API 시험. 서버(8000)가 떠 있어야 하며, 사진 읽기 주소 서명이 가능한 모드("sign")에서 돌릴 것.
(임대인 열람은 사진 읽기 주소를 붙이므로 PHOTO_BUCKET이 비면 503이 됨. 이 시험은 사진 저장소를 실제로 부르지 않음.)

실행: record-service/.venv/bin/python test/api/run_delivery.py [이름표]
시험 전에 test-data/load.py로 초기화하고, 끝에 다시 초기화해 시드 상태로 되돌림.
"""
import sys
import uuid
from urllib.parse import quote
import pathlib

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lib import *  # noqa

label = sys.argv[1] if len(sys.argv) > 1 else "sign"
S = Suite(f"delivery-{label}")
ck = S.check
SIGN = label == "sign"
load_seed()

R01, R02, R03, R04, R05, R06, R07 = (rid(i) for i in range(1, 8))
NOBODY = "00000000-0000-4000-8000-0000000009aa"
tok = {a: token(a) for a in ACCOUNTS}
H = lambda a: {"tok": tok[a]}
K = lambda: str(uuid.uuid4())
LID = {"L02": pid(302), "L03": pid(303), "L04": pid(304), "L05": pid(305), "L06": pid(306)}


def cnt(sql):
    try:
        return int(psql(sql))
    except ValueError:
        return -1


def steps(link, step=None):
    q = f"select count(*) from dlv.access_step_line where link_id='{LID[link]}'"
    return cnt(q + (f" and step='{step}'" if step else ""))


def views(link):
    return psql(f"select coalesce(sum(view_count),0) from dlv.view_summary where link_id='{LID[link]}'")


# ---------- 공유 링크 ----------
S.note("## 공유 링크(TC-29)")
sl = lambda rec, body, a="tenant-confirmed": api("POST", f"/records/{rec}/share-link", **({"tok": tok[a]} if a else {}), body=body)
r = sl(R02, {"draftKind": "FIRST"})
S.rec("share-link R-02", r)
url1 = (r.json or {}).get("linkUrl", "")
ck("TC-29", "공유 링크 가져오기 200·메시지 초안", r.status == 200 and "messageDraft" in r.json, f"{short(r)} 흠 {r.json['messageDraft']['defectCount']}건" if r.status == 200 else short(r), "200 + messageDraft")
r2 = sl(R02, {"draftKind": "FIRST"})
ck("TC-29", "같은 기록 재호출 시 같은 링크", r2.status == 200 and r2.json["linkUrl"] == url1, f"같은 링크={r2.json.get('linkUrl') == url1}", "같은 링크")
tok_part = url1.rsplit("/", 1)[-1]
ck("TC-29", "링크 값 길이 32자 이상·URL 안전 문자만", bool(re.fullmatch(r"[A-Za-z0-9_-]{32,64}", tok_part)), f"길이 {len(tok_part)}", "[A-Za-z0-9_-]{32,64}")
msg = r.json["messageDraft"]["text"] if r.status == 200 else ""
ck("TC-42", "메시지 초안에 법적 증거력 보장·불안 키우는 문구 없음", not re.search(r"(증거력|법적 효력|보장|반드시|책임을 묻|소송)", msg), msg.replace("\n", " / ")[:160], "금지 문구 0건")
ck("TC-29", "흠 10건 초과 시 '외 n건'", None, "시드에 흠 10건 넘는 확정 기록 없음(최대 5건)", "흠 10건 + 외 n건")
for nm, body in [("draftKind 없음", {}), ("draftKind 잘못된 값", {"draftKind": "THIRD"}), ("draftKind null", {"draftKind": None})]:
    r = sl(R02, body)
    ck("TC-29", f"공유 링크 거절: {nm}", r.status == 400 and r.code == "VALIDATION_FAILED", short(r), "400")
r = sl(R02, {"draftKind": "SECOND"})
ck("TC-49", "2번째 전달 초안(SECOND) 200", r.status == 200, short(r), "200")
r = sl(R01, {"draftKind": "FIRST"}, a="tenant-draft")
ck("TC-30", "확정 전 기록 링크 만들기 409 RECORD_NOT_CONFIRMED", r.status == 409 and r.code == "RECORD_NOT_CONFIRMED", short(r), "409")
r = sl(R02, {"draftKind": "FIRST"}, a="tenant-other")
ck("TC-31", "남의 기록 링크 만들기 403", r.status == 403 and r.code == "FORBIDDEN_NOT_OWNER", short(r), "403", sev="Critical")
r = sl(R02, {"draftKind": "FIRST"}, a=None)
ck("TC-43", "로그인 없이 링크 만들기 401", r.status == 401, short(r), "401")
r = sl(R02, {"draftKind": "FIRST"}, a="landlord-a")
ck("TC-43", "임대인 계정(주인 아님)이 링크 만들기 403", r.status == 403, short(r), "403", sev="Critical")
r = sl(NOBODY, {"draftKind": "FIRST"})
ck("TC-43", "없는 기록 링크 만들기: 404(계약 응답 목록에는 404 없음) 관찰", "obs", short(r), "404 또는 403")
r = sl("not-a-uuid", {"draftKind": "FIRST"})
ck("TC-43", "recordId UUID 아님 400", r.status == 400, short(r), "400")

# ---------- 보냄 기록 ----------
S.note("## 보냈다고 남기기(TC-30)")
dl = lambda rec, body, a="tenant-boundary", idem=True: api("POST", f"/records/{rec}/deliveries", **({"tok": tok[a]} if a else {}), body=body, idem=K() if idem is True else idem)
r = dl(R06, {"channel": "SMS", "round": "FIRST"}, idem=False)
ck("TC-30", "Idempotency-Key 없음 400 IDEMPOTENCY_KEY_REQUIRED", r.status == 400 and r.code == "IDEMPOTENCY_KEY_REQUIRED", short(r), "400")
r = dl(R06, {"channel": "SMS", "round": "FIRST"}, idem="nope")
ck("TC-30", "Idempotency-Key UUID 아님 400", r.status == 400, short(r), "400")
n0 = cnt(f"select count(*) from dlv.delivery_line where record_id='{R06}'")
k = K()
r = dl(R06, {"channel": "SMS", "round": "FIRST"}, idem=k)
S.rec("deliveries R-06", r)
ck("TC-30", "보냄 줄 남기기 201", r.status == 201 and r.json.get("replayed") is False, f"{short(r)} replayed={r.json.get('replayed')}", "201 replayed=false")
r2 = dl(R06, {"channel": "SMS", "round": "FIRST"}, idem=k)
ck("TC-30", "같은 키 재시도 200 replayed=true·줄 1개만 늘어남", r2.status == 200 and r2.json.get("replayed") is True and cnt(f"select count(*) from dlv.delivery_line where record_id='{R06}'") == n0 + 1, f"{short(r2)} 줄 {n0}→{cnt(f'select count(*) from dlv.delivery_line where record_id=' + chr(39) + R06 + chr(39))}", "200 replayed, +1줄")
r3 = dl(R06, {"channel": "KAKAOTALK", "round": "FIRST"}, idem=k)
ck("TC-30", "같은 키 + 다른 본문 422 IDEMPOTENCY_KEY_REUSED", r3.status == 422 and r3.code == "IDEMPOTENCY_KEY_REUSED", short(r3), "422")
r4 = dl(R06, {"channel": "SMS", "round": "FIRST"})
ck("TC-30", "다른 키는 새 줄(+1)", r4.status == 201 and cnt(f"select count(*) from dlv.delivery_line where record_id='{R06}'") == n0 + 2, short(r4), "201")
r = dl(R06, {"channel": "SMS", "round": "FIRST"}, a="tenant-other")
ck("TC-43", "남의 기록 보냄 남기기 403", r.status == 403, short(r), "403", sev="Critical")
r = dl(R06, {"channel": "SMS", "round": "FIRST"}, a=None)
ck("TC-43", "로그인 없이 401", r.status == 401, short(r), "401")
r = dl(NOBODY, {"channel": "SMS", "round": "FIRST"})
ck("TC-43", "없는 기록 404", r.status == 404, short(r), "404")
r = dl(R01, {"channel": "SMS", "round": "FIRST"}, a="tenant-draft")
ck("TC-30", "확정 전 기록 보냄 남기기 거절(계약 목록: 404 LINK_UNAVAILABLE, 링크 만들기는 409)", r.status in (404, 409), short(r), "404/409")
for nm, body in [("channel 잘못된 값", {"channel": "FAX", "round": "FIRST"}), ("round 잘못된 값", {"channel": "SMS", "round": "THIRD"}),
                 ("channel 없음", {"round": "FIRST"}), ("round 없음", {"channel": "SMS"}), ("빈 본문", {}), ("channel 소문자", {"channel": "sms", "round": "FIRST"})]:
    r = dl(R06, body)
    ck("TC-30", f"보냄 거절: {nm}", r.status == 400, short(r), "400")
r = api("POST", f"/records/{R06}/deliveries", **H("tenant-boundary"), raw=b"{", ctype="application/json", idem=K())
ck("TC-30", "깨진 JSON 400", r.status == 400, short(r), "400")

# ---------- 링크 열기(로그인 전) ----------
S.note("## 링크 열기·로그인 단계(TC-32)")
v0 = views("L02"); s0 = steps("L02", "LINK_OPENED")
r = api("GET", f"/links/{LINKS['L02']}")
S.rec("link open", r)
body = r.text
ck("TC-32", "로그인 전 열기 200", r.status == 200, short(r), "200")
ck("TC-32", "로그인 전 응답에 동·호수·집 사진·주소 번호 노출 0건", r.status == 200 and not re.search(r"(202동|1202호|amazonaws|photoNo|thumbnail)", body) and "***동 ***호" in body, f"maskedAddress={r.json.get('maskedAddress') if r.json else None}", "가림 문구만")
ck("TC-32", "로그인 전 열기가 열람 수를 올리지 않음", views("L02") == v0, f"{v0}→{views('L02')}", "열람 수 불변")
ck("TC-32", "로그인 전 열기는 '링크 열림' 단계 줄 +1", steps("L02", "LINK_OPENED") == s0 + 1, f"{s0}→{steps('L02', 'LINK_OPENED')}", "+1")
r = api("GET", f"/links/{LINKS['L02']}", headers={"User-Agent": "facebookexternalhit/1.1;kakaotalk-scrap/1.0;"})
ck("TC-32", "카카오톡 미리보기 봇(kakaotalk-scrap) 접속은 열림 단계로 세지 않음(응답은 200)", r.status == 200 and steps("L02", "LINK_OPENED") == s0 + 1, f"{r.status} 링크열림 {s0}→{steps('L02', 'LINK_OPENED')}(봇 접속 후)", "+0(봇 제외)")
r = api("GET", f"/links/{LINKS['L02']}", headers={"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) KAKAOTALK 10.8.0"})
ck("TC-32", "카카오톡 앱 안 브라우저(사람) 접속은 열림 단계로 셈", r.status == 200 and steps("L02", "LINK_OPENED") == s0 + 2, f"링크열림 {steps('L02', 'LINK_OPENED')}", "+1")
unknown = "x" * 40
cands = {"모양 맞는 없는 링크": unknown, "폐기된 옛 링크(L-04)": LINKS["L04old"]}
res = {}
for nm, v in cands.items():
    res[nm] = api("GET", f"/links/{v}")
    ck("TC-31", f"{nm} → 404 LINK_UNAVAILABLE", res[nm].status == 404 and res[nm].code == "LINK_UNAVAILABLE", short(res[nm]), "404 LINK_UNAVAILABLE")
a, b = res.values()
ck("TC-31", "없는 링크와 폐기된 링크의 응답 본문이 같음(존재 여부 추측 방지)", a.json["message"] == b.json["message"] and a.json["code"] == b.json["code"], f"{a.json['message']} / {b.json['message']}", "같은 문구")
weird = {"짧은 값": "abc", "점 포함": "a" * 20 + ".." + "b" * 20, "65자": "a" * 65, "유니코드": quote("가나다라마바사아자차카타파하" * 3), "공백 포함": "a" * 20 + "%20" + "b" * 20,
         "널 문자": "a" * 20 + "%00" + "b" * 20, "SQL 문자": "a'%20OR%201=1--" + "b" * 30, "경로 조작": "..%2F..%2Fetc%2Fpasswd", "아주 긴 값(4000자)": "a" * 4000}
for nm, v in weird.items():
    r = api("GET", f"/links/{v}")
    ck("TC-32", f"이상한 링크 값 안전 처리: {nm}", r.status in (404, 400, 422) and r.status < 500, short(r), "4xx(500 아님)")
ck("TC-32", "이상한 링크 값이 404(LINK_UNAVAILABLE)로 통일되는지 — 400/422면 형식 정보 노출(관찰)", "obs", ", ".join(sorted({short(api('GET', '/links/' + v)) for v in weird.values()})), "")

r1 = api("POST", f"/links/{LINKS['L06']}/login-start")
r2 = api("POST", f"/links/{LINKS['L06']}/login-start")
S.rec("login-start", r1)
c1 = (r1.cookies() or [""])[0]
st1 = (r1.json or {}).get("authorizeUrl", "")
ck("TC-03", "login-start 200 + 카카오 이동 주소에 state={링크}.{1회용값}", r1.status == 200 and "state=" in st1 and re.search(r"state=[A-Za-z0-9_-]{32,64}\.[A-Za-z0-9_-]{16,64}", st1) is not None, short(r1), "200")
ck("TC-03", "bj_oauth_nonce 쿠키 속성: HttpOnly·Secure·SameSite·Max-Age", all(x in c1 for x in ("HttpOnly", "Secure", "SameSite=lax", "Max-Age=600")), re.sub(r"=[A-Za-z0-9_-]{16,}", "=<NONCE>", c1), "HttpOnly; Secure; SameSite; 만료 있음")
n1 = re.search(r"bj_oauth_nonce=([^;]+)", c1); n2 = re.search(r"bj_oauth_nonce=([^;]+)", (r2.cookies() or [""])[0])
ck("TC-03", "1회용 값이 요청마다 다름(추측·재사용 방지)", bool(n1 and n2 and n1.group(1) != n2.group(1)), "서로 다름" if n1 and n2 and n1.group(1) != n2.group(1) else "같음", "다름")
ck("TC-03", "state의 1회용 값이 쿠키 값과 같음", bool(n1 and n1.group(1) in st1), "일치" if n1 and n1.group(1) in st1 else "불일치", "일치")
st = "abcdefghijklmnopqrstuvwxyz012345.abcdefghijklmnop"
rc = api("GET", f"/auth/kakao/web-callback?state={st}&code=x", cookie="bj_oauth_nonce=abcdefghijklmnop")
delc = " ".join(rc.cookies())
ck("TC-03", "콜백이 1회용 값 쿠키를 지울 때 심을 때와 같은 Path(/api/auth)를 씀", "bj_oauth_nonce" in delc and "Path=/api/auth" in delc and "Path=/api;" not in delc + ";", re.sub(r"expires=[^;]+; ", "", delc)[:160], "Path 일치(안 맞으면 브라우저가 못 지움)", sev="Low")
r = api("POST", f"/links/{unknown}/login-start")
ck("TC-32", "없는 링크 login-start 404", r.status == 404 and r.code == "LINK_UNAVAILABLE", short(r), "404")
for kind in ["LOGIN_FAILED", "LOGIN_CANCELLED", "PHONE_LOGIN_CLICKED"]:
    s1 = steps("L06", kind)
    r = api("POST", f"/links/{LINKS['L06']}/login-events", body={"kind": kind})
    ck("TC-32", f"login-events {kind} 204·단계 줄 +1", r.status == 204 and steps("L06", kind) == s1 + 1, f"{short(r)} {s1}→{steps('L06', kind)}", "204, +1")
for nm, body in [("LOGIN_COMPLETED(보고 불가 단계)", {"kind": "LOGIN_COMPLETED"}), ("OTHER_ACCOUNT_ATTEMPT(서버만 남기는 단계)", {"kind": "OTHER_ACCOUNT_ATTEMPT"}), ("잘못된 값", {"kind": "HACK"}), ("kind 없음", {})]:
    r = api("POST", f"/links/{LINKS['L06']}/login-events", body=body)
    ck("TC-32", f"login-events 거절: {nm}", r.status == 400, short(r), "400")
r = api("POST", f"/links/{unknown}/login-events", body={"kind": "LOGIN_FAILED"})
ck("TC-32", "없는 링크 login-events 404", r.status == 404, short(r), "404")
# 사건 남발(로그인 없이 누구나 부를 수 있음): 한도 확인
s_before = steps("L06")
for _ in range(30):
    api("POST", f"/links/{LINKS['L06']}/login-events", body={"kind": "LOGIN_FAILED"})
s_after = steps("L06")
ck("TC-32", "로그인 없이 부르는 login-events 반복 호출 제한(관찰: 30회 → 단계 줄 증가분)", "obs", f"단계 줄 +{s_after - s_before} (30회 호출). 호출 제한 없음이면 지표 오염·저장 증가 가능", "제한 정책은 계약에 없음(Rate Limiting은 개발 범위 항목)")

# ---------- 열람(TC-33~35, 38) ----------
S.note("## 열람·계정 묶기")
vw = lambda link, a=None, **kw: api("POST", f"/links/{LINKS[link]}/views", **({"tok": tok[a]} if a else {}), **kw)
r = vw("L02")
ck("TC-33", "로그인 없이 열람 401", r.status == 401, short(r), "401")
for kind in ["expired", "tampered", "alg_none", "wrong_key", "garbage"]:
    r = api("POST", f"/links/{LINKS['L02']}/views", tok=forged(kind, "landlord-a"))
    ck("TC-33", f"위조 토큰({kind})으로 열람 401", r.status == 401, short(r), "401", sev="Critical")
r = api("POST", f"/links/{unknown}/views", **H("landlord-a"))
ck("TC-33", "없는 링크 열람 404", r.status == 404 and r.code == "LINK_UNAVAILABLE", short(r), "404")
r = api("POST", f"/links/{LINKS['L04old']}/views", **H("landlord-a"))
ck("TC-31", "폐기된 옛 링크(L-04 옛) 열람 404 — 묶였던 계정이어도 거절", r.status == 404, short(r), "404", sev="Critical")
v0 = views("L02")
r = vw("L02", "landlord-a")
S.rec("views L-02 landlord-a", r)
j = r.json or {}
ck("TC-33", "묶인 계정(landlord-a) 열람 200·mode=LANDLORD·응답 가능", r.status == 200 and j.get("mode") == "LANDLORD" and j.get("respondEnabled") is True, f"{short(r)} mode={j.get('mode')}", "200 LANDLORD")
ck("TC-33", "열람 수 +1", int(views("L02")) == int(v0) + 1, f"{v0}→{views('L02')}", "+1")
bad_keys = re.findall(r"(original_key|originalKey|thumbnailKey|memberId|member_id|clientHash|serverHash|DB_|password|secret)", r.text)
ck("TC-45", "열람 응답에 저장소 내부 키·회원 번호·지문값·비밀 이름이 없음", not bad_keys, f"발견: {sorted(set(bad_keys))}" if bad_keys else "없음", "0건")
ck("TC-33", "열람 응답에 '늦게 올라감' 표시가 없음(임대인에게 숨김 규칙)", "lateUpload" not in r.text and "late" not in r.text.lower().replace("later", ""), "lateUpload 없음" if "lateUpload" not in r.text else "lateUpload 있음", "없음")
a0 = steps("L02", "OTHER_ACCOUNT_ATTEMPT")
r = vw("L02", "landlord-b")
ck("TC-34", "다른 계정(landlord-b) 열람 403 LINK_BOUND_TO_OTHER_ACCOUNT", r.status == 403 and r.code == "LINK_BOUND_TO_OTHER_ACCOUNT", short(r), "403", sev="Critical")
ck("TC-34", "다른 계정 시도는 기록만 남고 열람 수는 그대로", steps("L02", "OTHER_ACCOUNT_ATTEMPT") == a0 + 1 and int(views("L02")) == int(v0) + 1, f"시도줄 {a0}→{steps('L02', 'OTHER_ACCOUNT_ATTEMPT')} 열람수 {views('L02')}", "+1 / 불변")
ck("TC-34", "403 본문에 묶인 계정 번호가 새지 않음", ACCOUNTS["landlord-a"] not in r.text, r.text[:120], "없음")
v1 = views("L02")
r = vw("L02", "tenant-confirmed")
j = r.json or {}
ck("TC-38", "주인(임차인) 본인 접근은 OWNER_PREVIEW·열람 수 불변·묶지 않음", r.status == 200 and j.get("mode") == "OWNER_PREVIEW" and j.get("respondEnabled") is False and views("L02") == v1, f"{short(r)} mode={j.get('mode')} 열람수 {v1}→{views('L02')}", "200 OWNER_PREVIEW, 0")
r = vw("L02", "tenant-other")
ck("TC-34", "제3자 임차인 계정도 묶인 링크 열람 403", r.status == 403 and r.code == "LINK_BOUND_TO_OTHER_ACCOUNT", short(r), "403", sev="Critical")
# 처음 로그인한 계정 묶기(L-06)
v6 = views("L06")
r = vw("L06", "landlord-a")
bound = psql(f"select bound_member_id::text from dlv.share_link where link_id='{LID['L06']}'")
ck("TC-33", "L-06 처음 열람 200·그 계정에 링크 묶임·열람 1건", r.status == 200 and bound == ACCOUNTS["landlord-a"] and views("L06") == "1", f"{short(r)} 묶임={'landlord-a' if bound == ACCOUNTS['landlord-a'] else bound} 열람={views('L06')}", "200, 묶임, 1")
r = vw("L06", "landlord-b")
ck("TC-34", "L-06 묶인 뒤 다른 계정 403", r.status == 403, short(r), "403", sev="Critical")
# 링크 값 마스킹
# 링크 값 로그 검사는 run_security.py가 서버 로그 파일을 직접 읽어 판정함

# ---------- 임대인 상태 / 주인 미리보기 ----------
S.note("## 임대인 상태(TC-37)")
st_exp = {R07: ("tenant-boundary", "NOT_SENT"), R06: ("tenant-boundary", "VIEWED"), R05: ("tenant-other", "VIEWED_NO_RESPONSE"),
          R03: ("tenant-moveout", "ACKNOWLEDGED"), R04: ("tenant-moving-out", "OBJECTED")}
got = {}
for rec, (a, exp) in st_exp.items():
    r = api("GET", f"/records/{rec}/landlord-status", **H(a))
    got[rec] = (r.status, (r.json or {}).get("stage"), (r.json or {}).get("stageDayN"))
ck("TC-37", "R-07 보내지 않음 → NOT_SENT", got[R07][1] == "NOT_SENT", str(got[R07]), "NOT_SENT")
ck("TC-37", "R-06은 방금 L-06 첫 열람으로 보냄+열람 단계(시드의 SENT_NOT_VIEWED에서 바뀜)", got[R06][1] in ("VIEWED_AWAITING", "VIEWED_NO_RESPONSE", "VIEWED"), str(got[R06]), "열람 단계")
ck("TC-37", "R-05 첫 열람 6일째 → VIEWED_NO_RESPONSE(경계)", got[R05][1] == "VIEWED_NO_RESPONSE", str(got[R05]), "VIEWED_NO_RESPONSE")
ck("TC-37", "R-03 → ACKNOWLEDGED", got[R03][1] == "ACKNOWLEDGED", str(got[R03]), "ACKNOWLEDGED")
ck("TC-37", "R-04 → OBJECTED", got[R04][1] == "OBJECTED", str(got[R04]), "OBJECTED")
r = api("GET", f"/records/{R02}/landlord-status", **H("tenant-confirmed"))
ck("TC-37", "R-02 열람 5일째 → VIEWED_AWAITING(경계 직전)", (r.json or {}).get("stage") == "VIEWED_AWAITING" and r.json.get("stageDayN") == 5, f"{(r.json or {}).get('stage')} {(r.json or {}).get('stageDayN')}일째", "VIEWED_AWAITING 5일째")
ck("TC-37", "상태 응답에 열람 계정 번호·이름이 노출되지 않음", ACCOUNTS["landlord-a"] not in r.text and "memberId" not in r.text, "없음" if ACCOUNTS["landlord-a"] not in r.text else "회원 번호 노출", "없음")
r = api("GET", f"/records/{R02}/landlord-status", **H("tenant-other"))
ck("TC-43", "남의 기록 임대인 상태 403", r.status == 403, short(r), "403", sev="Critical")
r = api("GET", f"/records/{R02}/landlord-status", **H("landlord-a"))
ck("TC-43", "임대인(열람 계정)이 임차인용 상태 조회 403", r.status == 403, short(r), "403", sev="Critical")
r = api("GET", f"/records/{NOBODY}/landlord-status", **H("tenant-confirmed"))
ck("TC-43", "없는 기록 상태 404", r.status == 404, short(r), "404")
r = api("GET", f"/records/{R02}/landlord-status")
ck("TC-43", "로그인 없이 상태 401", r.status == 401, short(r), "401")

v2 = views("L02")
r = api("GET", f"/records/{R02}/landlord-preview", **H("tenant-confirmed"))
ck("TC-38", "집주인 화면으로 보기 200·열람 수 불변", r.status == 200 and views("L02") == v2, f"{short(r)} {v2}→{views('L02')}", "200, 불변")
r = api("GET", f"/records/{R02}/landlord-preview", **H("tenant-other"))
ck("TC-38", "남의 기록 미리보기 403", r.status == 403, short(r), "403", sev="Critical")
r = api("GET", f"/records/{R02}/landlord-preview")
ck("TC-38", "로그인 없이 미리보기 401", r.status == 401, short(r), "401")
r = api("GET", f"/records/{R01}/landlord-preview", **H("tenant-draft"))
ck("TC-38", "확정 전 기록 미리보기 409(계약 목록 409)", r.status == 409, short(r), "409")
r = api("GET", f"/records/{NOBODY}/landlord-preview", **H("tenant-confirmed"))
ck("TC-38", "없는 기록 미리보기 404/403 관찰", "obs", short(r), "계약 목록에 404 없음")

# ---------- 응답 ----------
S.note("## 응답(TC-36, 49)")
rp = lambda link, body, a="landlord-a", idem=True: api("POST", f"/links/{LINKS[link]}/responses", **({"tok": tok[a]} if a else {}), body=body, idem=K() if idem is True else idem)
ack = {"target": {"scope": "ALL"}, "kind": "ACKNOWLEDGED"}
r = rp("L02", ack, a=None)
ck("TC-36", "로그인 없이 응답 401", r.status == 401, short(r), "401")
r = rp("L02", ack, a="landlord-b")
ck("TC-36", "묶이지 않은 다른 계정 응답 403", r.status == 403, short(r), "403", sev="Critical")
r = rp("L02", ack, a="tenant-confirmed")
ck("TC-38", "기록 주인 본인 응답 403 OWNER_PREVIEW_ONLY", r.status == 403 and r.code == "OWNER_PREVIEW_ONLY", short(r), "403 OWNER_PREVIEW_ONLY", sev="Critical")
r = rp("L02", ack, idem=False)
ck("TC-36", "응답에 Idempotency-Key 없음 400", r.status == 400 and r.code == "IDEMPOTENCY_KEY_REQUIRED", short(r), "400")
r = rp(None if False else "L02", ack, idem="zzz")
ck("TC-36", "Idempotency-Key UUID 아님 400", r.status == 400, short(r), "400")
r = api("POST", f"/links/{unknown}/responses", **H("landlord-a"), body=ack, idem=K())
ck("TC-36", "없는 링크 응답 404", r.status == 404, short(r), "404")
r = api("POST", f"/links/{LINKS['L04old']}/responses", **H("landlord-a"), body=ack, idem=K())
ck("TC-31", "폐기된 옛 링크로 응답 404", r.status == 404, short(r), "404", sev="Critical")
bads = [("kind 잘못된 값", {"target": {"scope": "ALL"}, "kind": "LIKE"}), ("target 없음", {"kind": "ACKNOWLEDGED"}), ("kind 없음", {"target": {"scope": "ALL"}}),
        ("scope 잘못된 값", {"target": {"scope": "SOME"}, "kind": "ACKNOWLEDGED"}), ("글 301자", {"target": {"scope": "ALL"}, "kind": "OBJECTION", "text": "가" * 301}),
        ("section 잘못된 값", {"target": {"scope": "ITEM", "section": "MIDDLE"}, "kind": "ACKNOWLEDGED"}),
        ("공간 코드 잘못된 값", {"target": {"scope": "ITEM", "section": "FIRST", "spaceCode": "GARAGE"}, "kind": "ACKNOWLEDGED"}),
        ("photoKeys가 문자열", {"target": {"scope": "ALL"}, "kind": "OBJECTION", "text": "x", "photoKeys": "abc"}), ("빈 본문", {})]
for nm, body in bads:
    r = rp("L02", body)
    ck("TC-36", f"응답 거절: {nm}", r.status == 400, short(r), "400")
n_resp = cnt("select count(*) from dlv.response_line")
k = K()
r = api("POST", f"/links/{LINKS['L02']}/responses", **H("landlord-a"), body=ack, idem=k)
S.rec("응답 확인", r)
ck("TC-36", "확인 응답 201", r.status == 201, short(r) + " " + r.text[:140], "201")
r2 = api("POST", f"/links/{LINKS['L02']}/responses", **H("landlord-a"), body=ack, idem=k)
ck("TC-36", "같은 키 재시도 200 replayed·응답 줄 1개만 늘어남", r2.status == 200 and cnt("select count(*) from dlv.response_line") == n_resp + 1, f"{short(r2)} 줄 {n_resp}→{cnt('select count(*) from dlv.response_line')}", "200, +1")
r3 = api("POST", f"/links/{LINKS['L02']}/responses", **H("landlord-a"), body={**ack, "kind": "OBJECTION", "text": "다른 본문"}, idem=k)
ck("TC-36", "같은 키 + 다른 본문 422 IDEMPOTENCY_KEY_REUSED", r3.status == 422 and r3.code == "IDEMPOTENCY_KEY_REUSED", short(r3), "422")
r = rp("L02", {"target": {"scope": "ALL"}, "kind": "OBJECTION", "text": "가" * 300})
ck("TC-49", "이의 글 300자 허용(바꾸면 새 줄)", r.status == 201, short(r), "201")
ck("TC-36", "응답은 쌓기만: 줄 수가 줄지 않고 이전 줄이 그대로", cnt("select count(*) from dlv.response_line") == n_resp + 2, f"{n_resp}→{cnt('select count(*) from dlv.response_line')}", "+2")
r = rp("L02", {"target": {"scope": "ITEM", "section": "FIRST", "spaceCode": "ROOM", "photoNo": str(pid(499999))}, "kind": "OBJECTION", "text": "없는 사진"})
S.rec("없는 사진 대상", r)
ck("TC-36", "존재하지 않는 사진을 대상으로 한 응답 거절", 400 <= r.status < 500, short(r), "4xx", sev="Medium")
r = rp("L02", {"target": {"scope": "ITEM", "section": "FIRST", "spaceCode": "ROOM", "photoNo": str(pid(403001))}, "kind": "OBJECTION", "text": "다른 기록 사진"})
ck("TC-36", "다른 기록(R-03)의 사진을 대상으로 한 응답 거절(대상 소속 검증)", 400 <= r.status < 500, short(r), "4xx", sev="Medium")
r = rp("L02", {"target": {"scope": "ITEM", "section": "ADDITION", "additionId": str(pid(503))}, "kind": "ACKNOWLEDGED"})
ck("TC-36", "다른 기록(R-06)의 추가 기록을 대상으로 한 응답 거절", 400 <= r.status < 500, short(r), "4xx", sev="Medium")
# 이의 사진 키에 임의 저장소 키 끼워 넣기
evil_key = f"seed/{R03}/{pid(403001)}-a1_orig"
r = rp("L02", {"target": {"scope": "ALL"}, "kind": "OBJECTION", "text": "키 주입", "photoKeys": [evil_key, "../../etc/passwd"]})
S.rec("임의 저장소 키 주입", r)
ck("TC-36", "이의 사진 키로 이 링크가 올린 적 없는 저장소 키(다른 기록 원본)를 넣을 수 없음", 400 <= r.status < 500, f"{short(r)}", "4xx(받아들이면 임차인 조회 때 남의 원본 읽기 주소가 발급될 수 있음)", sev="Critical")
rs = api("GET", f"/records/{R02}/landlord-status", **H("tenant-confirmed"))
leaked = evil_key in rs.text or ("403001" in rs.text and "amazonaws" in rs.text)
ck("TC-36", "임차인 상태 응답에 주입 키의 읽기 주소가 나타나지 않음", not leaked, "주입 키 노출됨" if leaked else "노출 없음", "없음", sev="Critical")
r = rp("L02", {"target": {"scope": "ALL"}, "kind": "OBJECTION", "text": "사진 키 수 제한", "photoKeys": [f"k{i}" for i in range(200)]})
ck("TC-49", "photoKeys 200개 같은 과다 입력 거절(상한 없음이면 저장 폭증)", 400 <= r.status < 500, short(r), "4xx", sev="Low")
rs = api("GET", f"/records/{R02}/landlord-status", **H("tenant-confirmed"))
ck("TC-36", "응답 후 상태 단계 갱신·응답 줄 노출", rs.status == 200 and rs.json.get("stage") in ("OBJECTED", "ACKNOWLEDGED") and len(rs.json.get("responses", [])) >= 2, f"{rs.json.get('stage')} 응답 {len(rs.json.get('responses', []))}줄 canFixLink={rs.json.get('canFixLink')}", "OBJECTED 등")
ck("TC-39", "응답이 생기면 canFixLink=false", rs.json.get("canFixLink") is False, f"canFixLink={rs.json.get('canFixLink')}", "false")
r = rp("L06", ack, a="landlord-b")
ck("TC-36", "L-06에 묶이지 않은 계정(landlord-b)이 응답 403", r.status == 403, short(r), "403", sev="Critical")
# 처음 열람하지 않은 계정이 링크에 응답 가능한지: L-05(landlord-b 묶임)를 landlord-a가
r = api("POST", f"/links/{LINKS['L05']}/responses", **H("landlord-a"), body=ack, idem=K())
ck("TC-36", "열람 안 한 계정이 남의 링크(L-05)에 응답 403", r.status == 403, short(r), "403", sev="Critical")
# 아직 아무도 묶이지 않은 링크에 응답을 먼저 보내기(열람 없이 묶기 우회)
load_seed()
r = api("POST", f"/links/{LINKS['L06']}/responses", **H("landlord-b"), body=ack, idem=K())
ck("TC-36", "열람(묶기) 전에 응답부터 보내면 거절·묶이지 않음", r.status == 403 and psql(f"select coalesce(bound_member_id::text,'') from dlv.share_link where link_id='{LID['L06']}'") == "", f"{short(r)} bound='{psql(chr(115)+'elect coalesce(bound_member_id::text,'+chr(39)+chr(39)+') from dlv.share_link where link_id='+chr(39)+LID['L06']+chr(39))}'", "403, 묶이지 않음", sev="Major")

# ---------- 이의 사진(저장소 경로) ----------
S.note("## 이의 사진")
jpg = fake_jpeg(5)
ob = lambda link, a, file: api("POST", f"/links/{LINKS[link]}/objection-photos", **({"tok": tok[a]} if a else {}), raw=multipart({}, file)[0], ctype=multipart({}, file)[1])
b_, c_ = multipart({}, ("a.jpg", "image/jpeg", jpg))
r = api("POST", f"/links/{LINKS['L02']}/objection-photos", raw=b_, ctype=c_)
ck("TC-49", "로그인 없이 이의 사진 올리기 401", r.status == 401, short(r), "401")
b_, c_ = multipart({}, ("a.jpg", "image/jpeg", jpg))
r = api("POST", f"/links/{LINKS['L02']}/objection-photos", **H("landlord-b"), raw=b_, ctype=c_)
ck("TC-49", "묶이지 않은 계정 이의 사진 올리기 403", r.status == 403, short(r), "403", sev="Critical")
b_, c_ = multipart({}, ("a.jpg", "image/jpeg", jpg))
r = api("POST", f"/links/{unknown}/objection-photos", **H("landlord-a"), raw=b_, ctype=c_)
ck("TC-49", "없는 링크에 이의 사진 올리기 404", r.status == 404, short(r), "404")
b_, c_ = multipart({}, ("a.txt", "text/plain", b"hello"))
r = api("POST", f"/links/{LINKS['L02']}/objection-photos", **H("landlord-a"), raw=b_, ctype=c_)
ck("TC-49", "텍스트 파일 이의 사진 415", r.status == 415 and r.code == "UNSUPPORTED_FILE_TYPE", short(r), "415")
b_, c_ = multipart({}, None)
r = api("POST", f"/links/{LINKS['L02']}/objection-photos", **H("landlord-a"), raw=b_, ctype=c_)
ck("TC-49", "파일 없이 올리기 400", r.status == 400, short(r), "400")
ck("TC-49", "이의 사진 올리기 201(사진 키 발급)", None, "S3 없음. 이 모드에서 저장소 쓰기는 실행하지 않음", "201")

# ---------- 새 링크·계정 풀기(TC-31, 39) ----------
S.note("## 새 링크·계정 풀기")
rs_ = lambda rec, a, **kw: api("POST", f"/records/{rec}/share-link/reissue", **({"tok": tok[a]} if a else {}), **kw)
ub = lambda rec, a: api("DELETE", f"/records/{rec}/share-link/bound-account", **({"tok": tok[a]} if a else {}))
load_seed()
r = rs_(R03, "tenant-moveout")
ck("TC-31", "응답이 있는 R-03 새 링크 409 LANDLORD_ALREADY_RESPONDED", r.status == 409 and r.code == "LANDLORD_ALREADY_RESPONDED", short(r), "409", sev="Major")
r = rs_(R04, "tenant-moving-out")
ck("TC-31", "응답이 있는 R-04 새 링크 409", r.status == 409 and r.code == "LANDLORD_ALREADY_RESPONDED", short(r), "409")
r = ub(R03, "tenant-moveout")
ck("TC-39", "응답이 있는 R-03 계정 풀기 409", r.status == 409 and r.code == "LANDLORD_ALREADY_RESPONDED", short(r), "409")
r = ub(R04, "tenant-moving-out")
ck("TC-39", "응답이 있는 R-04 계정 풀기 409", r.status == 409, short(r), "409")
ck("TC-31", "남의 기록 새 링크 403", rs_(R05, "tenant-confirmed").status == 403, short(rs_(R05, "tenant-confirmed")), "403", sev="Critical")
ck("TC-31", "남의 기록 계정 풀기 403", ub(R05, "tenant-confirmed").status == 403, short(ub(R05, "tenant-confirmed")), "403", sev="Critical")
ck("TC-31", "로그인 없이 새 링크·계정 풀기 401", rs_(R05, None).status == 401 and ub(R05, None).status == 401, f"{short(rs_(R05, None))}, {short(ub(R05, None))}", "401")
ck("TC-31", "없는 기록 새 링크 404", rs_(NOBODY, "tenant-other").status == 404, short(rs_(NOBODY, "tenant-other")), "404")
ck("TC-31", "확정 전 기록 새 링크 거절(409/404)", rs_(R01, "tenant-draft").status in (404, 409), short(rs_(R01, "tenant-draft")), "409")
r = rs_(R05, "tenant-other")
S.rec("reissue R-05", r)
newurl = (r.json or {}).get("linkUrl", "")
ck("TC-31", "응답 없는 R-05 새 링크 201·새 값", r.status == 201 and newurl and not newurl.endswith(LINKS["L05"]), short(r), "201, 다른 링크")
ck("TC-31", "새 링크 값이 32자 이상 무작위·옛 링크와 겹치지 않음", bool(re.fullmatch(r"[A-Za-z0-9_-]{32,64}", newurl.rsplit("/", 1)[-1])), f"길이 {len(newurl.rsplit('/', 1)[-1])}", "32자+")
r = api("GET", f"/links/{LINKS['L05']}")
ck("TC-31", "이전 링크(L-05) 열기 404", r.status == 404 and r.code == "LINK_UNAVAILABLE", short(r), "404", sev="Critical")
r = api("POST", f"/links/{LINKS['L05']}/views", **H("landlord-b"))
ck("TC-31", "이전 링크로 묶였던 계정이 열람해도 404", r.status == 404, short(r), "404", sev="Critical")
r = api("POST", f"/links/{LINKS['L05']}/responses", **H("landlord-b"), body=ack, idem=K())
ck("TC-31", "이전 링크로 응답 404", r.status == 404, short(r), "404", sev="Critical")
nv = newurl.rsplit("/", 1)[-1]
r = api("POST", f"/links/{nv}/views", **H("landlord-b"))
ck("TC-31", "새 링크는 새로 열람·묶기 가능(이전 묶음 이어받지 않음)", r.status == 200, short(r), "200")
# 계정 풀기: R-02 (응답 없음, landlord-a 묶임) — 앞에서 응답을 남겼으므로 load_seed 이후 상태
steps_before = cnt(f"select count(*) from dlv.access_step_line where link_id='{LID['L02']}'")
views_before = psql(f"select count(*) from dlv.view_summary where link_id='{LID['L02']}'")
r = ub(R02, "tenant-confirmed")
S.rec("unbind R-02", r)
ck("TC-39", "응답 없는 R-02 계정 풀기 200", r.status == 200, short(r) + " " + r.text[:100], "200")
r = vw("L02", "landlord-a")
ck("TC-39", "풀린 계정(landlord-a)이 다시 열람 → 200으로 다시 묶임(관찰). 시나리오 문구 '풀린 계정 거절'과 설계(묶음 비우고 같은 링크 재사용)가 어긋남", "obs", short(r), "설계 확인 필요")
r_b = vw("L02", "landlord-b")
S.rec("풀린 뒤 landlord-b", r_b)
ck("TC-39", "계정 풀기 뒤 열람·단계 줄이 지워지지 않음(풀기 전보다 줄지 않음)", cnt(f"select count(*) from dlv.access_step_line where link_id='{LID['L02']}'") >= steps_before and int(psql(f"select count(*) from dlv.view_summary where link_id='{LID['L02']}'")) >= int(views_before), f"단계 줄 {steps_before}→{cnt(f'select count(*) from dlv.access_step_line where link_id=' + chr(39) + LID['L02'] + chr(39))}, 열람 요약 줄 {views_before}→{psql(f'select count(*) from dlv.view_summary where link_id=' + chr(39) + LID['L02'] + chr(39))}", "줄지 않음")
r = ub(R07, "tenant-boundary")
ck("TC-39", "링크 없는 기록(R-07) 계정 풀기 4xx(500 아님)", 400 <= r.status < 500, short(r), "404/409")

S.finish()
load_seed()
