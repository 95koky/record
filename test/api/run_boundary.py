#!/usr/bin/env python3
"""TC-23 8일째 0시 경계. 서버를 FIXED_NOW로 띄운 뒤 실행: run_boundary.py before|after
before: FIXED_NOW=2026-12-11T23:59:59+09:00(R-06 입주 7일째 마지막 초, 허용 기대)
after : FIXED_NOW=2026-12-12T00:00:00+09:00(마감 순간, ADDITION_PERIOD_ENDED 기대)
R-06 입주일은 시드 적재일 - 6일이므로 적재한 날에만 맞음. 사진은 없는 번호를 써서 마감 판단만 가려냄(기간 판정이 사진 검사보다 앞).
"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lib import *
mode = sys.argv[1]
S = Suite(f"boundary-{mode}")
load_seed()
t = token("tenant-boundary")
r = api("POST", f"/records/{rid(6)}/additions", tok=t, body={"photoNos": [str(pid(499999))], "text": "경계"}, idem=str(uuid.uuid4()))
rr = api("GET", "/me/records", tok=t)
open6 = None
if rr.status == 200:
    for x in rr.json["records"]:
        if x["recordId"] == rid(6):
            open6 = x.get("additionOpen")
if mode == "before":
    S.check("TC-23", "마감 1초 전(7일째 23:59:59 KST) R-06 추가 기록은 기간 검사를 통과", r.code != "ADDITION_PERIOD_ENDED" and r.status < 500, f"{short(r)} additionOpen={open6}", "ADDITION_PERIOD_ENDED 아님(사진 번호가 없어 다른 422)", sev="Major")
    S.check("TC-23", "마감 1초 전 모아 보기 additionOpen=true", open6 is True, f"additionOpen={open6}", "true")
else:
    S.check("TC-23", "마감 순간(8일째 00:00:00 KST) R-06 추가 기록 422 ADDITION_PERIOD_ENDED", r.status == 422 and r.code == "ADDITION_PERIOD_ENDED", f"{short(r)} additionOpen={open6}", "422 ADDITION_PERIOD_ENDED", sev="Major")
    S.check("TC-23", "마감 순간 모아 보기 additionOpen=false", open6 is False, f"additionOpen={open6}", "false")
S.finish()
