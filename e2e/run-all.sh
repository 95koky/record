#!/bin/bash
# 전체 시험 실행(서버 8000, 임차인 3000, 임대인 3001이 떠 있어야 함). 결과 기록: ../.temp/browser/notes.jsonl
# 재시험: ./run-all.sh "TC-31|TC-36"  처럼 grep 값을 주면 해당 시험만 돌림
cd "$(dirname "$0")"
if [ -n "$1" ]; then npx playwright test --grep "$1"; else : > ../.temp/browser/notes.jsonl; npx playwright test; fi
