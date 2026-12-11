#!/usr/bin/env python3
"""notes.jsonl 에서 항목별 마지막 결과만 뽑아 표로 출력(리포트 작성 보조)"""
import json, sys
p = sys.argv[1] if len(sys.argv) > 1 else '../.temp/browser/notes.jsonl'
last = {}
order = []
for l in open(p):
    d = json.loads(l)
    if d['id'] not in last: order.append(d['id'])
    last[d['id']] = d
cnt = {}
for k in order:
    cnt[last[k]['status']] = cnt.get(last[k]['status'], 0) + 1
print(cnt)
for k in order:
    d = last[k]
    print(f"[{d['status']}] {k} :: {d['detail'][:int(sys.argv[2]) if len(sys.argv)>2 else 200]}")
