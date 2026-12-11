#!/usr/bin/env python3
"""같은 Idempotency-Key로 추가 기록(R-02)을 동시에 보내는 시험. 사용: probe_addition_race.py [반복 수] [동시 수]. 결과는 out/probe-addition.log."""
import sys, pathlib, threading
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lib import *
from collections import Counter
t = token("tenant-confirmed")
N = int(sys.argv[2]) if len(sys.argv) > 2 else 8
LOG, total = [], Counter()
for i in range(int(sys.argv[1]) if len(sys.argv) > 1 else 6):
    load_seed()
    k = str(uuid.uuid4())
    body = {"photoNos": [str(pid(402016))], "label": "OTHER", "text": "동시 시험"}
    out = [None] * N
    bar = threading.Barrier(N)
    def go(j):
        bar.wait(); out[j] = api("POST", f"/records/{rid(2)}/additions", tok=t, body=body, idem=k)
    ts = [threading.Thread(target=go, args=(j,)) for j in range(N)]
    [x.start() for x in ts]; [x.join() for x in ts]
    c = Counter(short(r) for r in out); total.update(c)
    rows = psql(f"select count(*) from rec.addition where record_id='{rid(2)}'")
    line = f"{i} {dict(c)} 추가 기록 줄 수 {rows}(시작 시 2)"
    print(line); LOG.append(line)
LOG.append("합계 " + str(dict(total)))
(OUT / "probe-addition.log").write_text("\n".join(LOG) + "\n")
load_seed()
