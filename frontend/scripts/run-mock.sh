#!/usr/bin/env bash
# Prism Mock 2개를 띄운다(기록=PRISM_RECORD_PORT, 전달확인=PRISM_DELIVERY_PORT). 종료는 Ctrl+C.
# docker compose --profile mock up 으로도 같은 포트에 띄울 수 있다. 둘을 동시에 켜지 않는다.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
REC_PORT="${PRISM_RECORD_PORT:-4010}"
DLV_PORT="${PRISM_DELIVERY_PORT:-4011}"
trap 'kill 0' EXIT INT TERM
npx prism mock -p "$REC_PORT" ../docs/design/api/record-service-api.yaml &
npx prism mock -p "$DLV_PORT" ../docs/design/api/delivery-service-api.yaml &
wait
