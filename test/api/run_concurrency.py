#!/usr/bin/env python3
"""동시 요청 경쟁 시험(서버 8000, 사진 읽기 주소 서명이 가능한 "sign" 모드). 사진 저장소 의존 경쟁(TC-08·21)은 제외.

각 시험은 스레드 N개를 한 시각에 풀어 놓고(Barrier) DB 줄 수로 결과를 확인함. 시험마다 load.py로 초기화.
실행: record-service/.venv/bin/python test/api/run_concurrency.py
"""
import sys
import uuid
import pathlib
import threading
from collections import Counter

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lib import *  # noqa

S = Suite("concurrency")
ck = S.check
R01, R02, R03, R04, R05, R06, R07 = (rid(i) for i in range(1, 8))
tok = {a: token(a) for a in ACCOUNTS}
LID = {"L02": pid(302), "L05": pid(305), "L06": pid(306)}
ROUNDS = 10


def fire(jobs):
    """jobs: 호출 함수 목록. 한꺼번에 시작해 응답 목록을 돌려줌."""
    out = [None] * len(jobs)
    bar = threading.Barrier(len(jobs))

    def run(i, f):
        bar.wait()
        try:
            out[i] = f()
        except Exception as e:  # noqa
            out[i] = e

    ts = [threading.Thread(target=run, args=(i, f)) for i, f in enumerate(jobs)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    return out


def codes(rs):
    return Counter(short(r) if isinstance(r, R) else repr(r)[:40] for r in rs)


# ---- TC-35: 묶이지 않은 링크 L-06에 여러 계정이 동시에 첫 열람 ----
accts = ["landlord-a", "landlord-b", "tenant-draft", "tenant-empty", "tenant-other"]
bad_rounds = []
agg = Counter()
for i in range(ROUNDS):
    load_seed()
    rs = fire([(lambda a=a: api("POST", f"/links/{LINKS['L06']}/views", tok=tok[a])) for a in accts])
    c = codes(rs)
    agg.update(c)
    bound = psql(f"select coalesce(bound_member_id::text,'') from dlv.share_link where link_id='{LID['L06']}'")
    vs = psql(f"select count(*)||':'||coalesce(sum(view_count),0)||':'||coalesce(string_agg(member_id::text,','),'') from dlv.view_summary where link_id='{LID['L06']}'")
    ok200 = [a for a, r in zip(accts, rs) if isinstance(r, R) and r.status == 200]
    ok = (len(ok200) == 1 and bound == ACCOUNTS[ok200[0]] and vs.startswith("1:1:") and all(isinstance(r, R) and r.status in (200, 403) for r in rs))
    if not ok:
        bad_rounds.append((i, dict(c), bound[-4:], vs))
S.note(f"TC-35 집계: {dict(agg)}")
ck("TC-35", f"{len(accts)}개 계정 동시 첫 열람 × {ROUNDS}회: 매번 정확히 1개만 묶이고(200 1건·나머지 403) 열람 요약 1줄·횟수 1", not bad_rounds, f"이상 {len(bad_rounds)}/{ROUNDS}회 {bad_rounds[:2]} 총응답 {dict(agg)}", "매 회 200 1건 + 403 4건, 묶인 계정=200 받은 계정", sev="Critical")
ck("TC-35", "동시 열람 중 5xx 0건", not any(k.startswith("5") or "Exception" in k for k in agg), str(dict(agg)), "5xx 0건", sev="Critical")

# ---- 같은 키 동시 보냄 남기기 ----
load_seed()
k = str(uuid.uuid4())
n0 = int(psql(f"select count(*) from dlv.delivery_line where record_id='{R06}'"))
rs = fire([(lambda: api("POST", f"/records/{R06}/deliveries", tok=tok["tenant-boundary"], body={"channel": "SMS", "round": "FIRST"}, idem=k)) for _ in range(10)])
n1 = int(psql(f"select count(*) from dlv.delivery_line where record_id='{R06}'"))
c = codes(rs)
ck("TC-30", "같은 Idempotency-Key 10건 동시: 보냄 줄 1개만 늘어남·5xx 없음", n1 == n0 + 1 and not any(isinstance(r, Exception) or r.status >= 500 for r in rs), f"줄 {n0}→{n1} 응답 {dict(c)}", "+1줄, 201 1건 + 200 replayed", sev="Major")
rep = sum(1 for r in rs if isinstance(r, R) and r.status == 200 and (r.json or {}).get("replayed") is True)
ck("TC-30", "동시 재시도 응답이 replayed=true로 첫 결과를 돌려줌", rep >= 1 and sum(1 for r in rs if isinstance(r, R) and r.status == 201) == 1, f"201 {sum(1 for r in rs if isinstance(r, R) and r.status == 201)}건, replayed {rep}건", "201 1건")
# 다른 회원이 같은 키: 범위가 회원별이라 각자 처리
k2 = str(uuid.uuid4())
n0 = int(psql("select count(*) from dlv.delivery_line"))
ra = api("POST", f"/records/{R06}/deliveries", tok=tok["tenant-boundary"], body={"channel": "OTHER", "round": "SECOND"}, idem=k2)
rb = api("POST", f"/records/{R02}/deliveries", tok=tok["tenant-confirmed"], body={"channel": "OTHER", "round": "SECOND"}, idem=k2)
ck("TC-30", "다른 회원이 같은 키를 써도 서로 영향 없음(키 범위=회원+작업+키)", ra.status == 201 and rb.status == 201 and rb.json.get("replayed") is False, f"{short(ra)}, {short(rb)} replayed={rb.json.get('replayed') if rb.json else None}", "둘 다 201")

# ---- 같은 키 동시 응답 ----
load_seed()
k = str(uuid.uuid4())
n0 = int(psql("select count(*) from dlv.response_line"))
body = {"target": {"scope": "ALL"}, "kind": "ACKNOWLEDGED"}
rs = fire([(lambda: api("POST", f"/links/{LINKS['L02']}/responses", tok=tok["landlord-a"], body=body, idem=k)) for _ in range(10)])
n1 = int(psql("select count(*) from dlv.response_line"))
c = codes(rs)
ck("TC-36", "같은 키 응답 10건 동시: 응답 줄 1개만 늘어남·5xx 없음", n1 == n0 + 1 and not any(isinstance(r, Exception) or r.status >= 500 for r in rs), f"줄 {n0}→{n1} 응답 {dict(c)}", "+1줄", sev="Major")
# 서로 다른 키 동시 응답(응답 바꾸기)
load_seed()
n0 = int(psql("select count(*) from dlv.response_line"))
rs = fire([(lambda: api("POST", f"/links/{LINKS['L02']}/responses", tok=tok["landlord-a"], body=body, idem=str(uuid.uuid4()))) for _ in range(6)])
n1 = int(psql("select count(*) from dlv.response_line"))
ck("TC-36", "다른 키 응답 6건 동시: 모두 쌓임(쌓기만)·5xx 없음", n1 == n0 + 6 and all(isinstance(r, R) and r.status == 201 for r in rs), f"줄 {n0}→{n1} 응답 {dict(codes(rs))}", "+6줄 201×6")

# ---- 추가 기록: 같은 키 / 다른 키로 같은 사진 ----
load_seed()
photo = str(pid(402016))
k = str(uuid.uuid4())
body = {"photoNos": [photo], "label": "OTHER", "text": "동시 시험"}
n0 = int(psql(f"select count(*) from rec.addition where record_id='{R02}'"))
rs = fire([(lambda: api("POST", f"/records/{R02}/additions", tok=tok["tenant-confirmed"], body=body, idem=k)) for _ in range(8)])
n1 = int(psql(f"select count(*) from rec.addition where record_id='{R02}'"))
ck("TC-22", "같은 키 추가 기록 8건 동시: 1건만 쌓임·5xx 없음", n1 == n0 + 1 and not any(isinstance(r, Exception) or r.status >= 500 for r in rs), f"줄 {n0}→{n1} 응답 {dict(codes(rs))}", "+1건", sev="Major")
load_seed()
n0 = int(psql(f"select count(*) from rec.addition where record_id='{R02}'"))
rs = fire([(lambda: api("POST", f"/records/{R02}/additions", tok=tok["tenant-confirmed"], body=body, idem=str(uuid.uuid4()))) for _ in range(8)])
n1 = int(psql(f"select count(*) from rec.addition where record_id='{R02}'"))
owners = psql(f"select count(*) from rec.photo where photo_no='{photo}' and addition_id is not null")
ck("TC-22", "다른 키 8건이 같은 사진을 동시에 묶음: 추가 기록 1건만·사진 1장은 한 추가 기록에만(중복 묶음 없음)", n1 == n0 + 1 and not any(isinstance(r, Exception) or r.status >= 500 for r in rs), f"줄 {n0}→{n1} 사진 묶임 {owners} 응답 {dict(codes(rs))}", "+1건", sev="Major")

# ---- 새 링크 동시 만들기: 활성 링크는 1개만 ----
load_seed()
rs = fire([(lambda: api("POST", f"/records/{R05}/share-link/reissue", tok=tok["tenant-other"])) for _ in range(6)])
act = psql(f"select count(*) from dlv.share_link where record_id='{R05}' and revoked_at is null")
ck("TC-31", "새 링크 만들기 6건 동시: 활성 링크는 정확히 1개·5xx 없음", act == "1" and not any(isinstance(r, Exception) or r.status >= 500 for r in rs), f"활성 {act} 응답 {dict(codes(rs))}", "활성 1개", sev="Major")
# 링크 가져오기(share-link) 동시 최초 호출: 활성 링크 1개
load_seed()
psql(f"select 1")
rs = fire([(lambda: api("POST", f"/records/{R07}/share-link", tok=tok["tenant-boundary"], body={"draftKind": "FIRST"})) for _ in range(8)])
act = psql(f"select count(*) from dlv.share_link where record_id='{R07}' and revoked_at is null")
urls = {r.json["linkUrl"] for r in rs if isinstance(r, R) and r.status == 200}
ck("TC-29", "링크가 없는 R-07에 최초 링크 가져오기 8건 동시: 활성 링크 1개·모두 같은 링크", act == "1" and len(urls) == 1 and all(isinstance(r, R) and r.status == 200 for r in rs), f"활성 {act} 서로 다른 링크 {len(urls)}개 응답 {dict(codes(rs))}", "활성 1, 같은 링크", sev="Major")

# ---- 응답 vs 새 링크 경쟁(응답이 있으면 새 링크가 막혀야 함) ----
anom = []
for i in range(8):
    load_seed()
    bind = lambda: api("POST", f"/links/{LINKS['L02']}/responses", tok=tok["landlord-a"], body={"target": {"scope": "ALL"}, "kind": "ACKNOWLEDGED"}, idem=str(uuid.uuid4()))
    fix = lambda: api("POST", f"/records/{R02}/share-link/reissue", tok=tok["tenant-confirmed"])
    a, b = fire([bind, fix])
    if isinstance(a, R) and isinstance(b, R) and a.status == 201 and b.status == 201:
        anom.append((i, "응답 201과 새 링크 201이 둘 다 성공"))
    resp = psql(f"select count(*) from dlv.response_line where link_id='{LID['L02']}'")
    rev = psql(f"select count(*) from dlv.share_link where link_id='{LID['L02']}' and revoked_at is not null")
    if resp != "0" and rev != "0" and isinstance(b, R) and b.status == 201:
        anom.append((i, f"응답 줄 {resp}개가 있는데 옛 링크가 폐기됨"))
ck("TC-31/36", "응답 남기기와 새 링크 만들기를 동시에 8회: '응답이 있으면 새 링크 거절' 규칙이 깨지지 않음", not anom, f"이상 {len(anom)}/8회 {anom[:2]}", "둘 다 성공하는 경우 0회", sev="Major")

# ---- 같은 계정 집 정보 동시 생성 ----
load_seed()
n0 = int(psql(f"select count(*) from rec.record where owner_member_id='{ACCOUNTS['tenant-empty']}'")) if psql("select 1 from information_schema.columns where table_schema='rec' and table_name='record' and column_name='owner_member_id'") else -1
rs = fire([(lambda: api("POST", "/records", tok=tok["tenant-empty"], body={"address": "동시 시험 주소", "addressDetail": "1", "moveInDate": "2026-12-11"})) for _ in range(6)])
ck("TC-04", "같은 계정이 집 정보를 6건 동시 저장: 5xx 없음(중복 초안 허용 여부는 별도 관찰)", not any(isinstance(r, Exception) or r.status >= 500 for r in rs), f"응답 {dict(codes(rs))}", "5xx 0건")

# ---- 가벼운 부하: 읽기 30건 동시 ----
load_seed()
t0 = time.time()
rs = fire([(lambda: api("GET", f"/records/{R02}/landlord-status", tok=tok["tenant-confirmed"])) for _ in range(30)])
ms = sorted(r.ms for r in rs if isinstance(r, R))
ck("TC-41", "임대인 상태 조회 30건 동시: 전부 200·5xx 0건(성능 실측은 배포 뒤)", all(isinstance(r, R) and r.status == 200 for r in rs), f"전부 200={all(isinstance(r, R) and r.status == 200 for r in rs)} p50={ms[len(ms)//2]:.0f}ms max={ms[-1]:.0f}ms (로컬, 참고용)", "200×30")

S.finish()
load_seed()
