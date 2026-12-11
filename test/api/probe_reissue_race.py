#!/usr/bin/env python3
"""새 링크 만들기 동시 호출 재현(R-05, tenant-other). 사용: probe_reissue_race.py [반복 수] [동시 수]. 500이 몇 번 나오는지 센다."""
import sys, pathlib, threading
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lib import *
from collections import Counter
tk = token("tenant-other")
total = Counter()
LOG = []
for i in range(int(sys.argv[1]) if len(sys.argv) > 1 else 10):
    load_seed()
    N = int(sys.argv[2]) if len(sys.argv) > 2 else 2
    out = [None] * N
    bar = threading.Barrier(N)
    def go(j):
        bar.wait(); out[j] = api("POST", f"/records/{rid(5)}/share-link/reissue", tok=tk)
    ts = [threading.Thread(target=go, args=(j,)) for j in range(N)]
    [t.start() for t in ts]; [t.join() for t in ts]
    total.update(short(r) for r in out)
    act = psql(f"select count(*) from dlv.share_link where record_id='{rid(5)}' and revoked_at is null")
    line = f"{i} {[short(r) for r in out]} 활성 링크 {act}"; print(line); LOG.append(line)
print(dict(total)); LOG.append(str(dict(total))); (OUT / "probe-reissue.log").write_text("\n".join(LOG) + "\n")
load_seed()
