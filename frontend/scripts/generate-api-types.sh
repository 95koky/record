#!/usr/bin/env bash
# 두 API 명세(docs/design/api/*.yaml)에서 TypeScript 타입을 만든다.
# openapi-typescript 7.13.0 은 TypeScript 5.x 가 필요해 tools/api-types 에 따로 설치해 둔다(TypeScript 7 에서는 실행 오류).
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
[ -d tools/api-types/node_modules ] || (cd tools/api-types && npm install)
OUT="src/types/generated"
mkdir -p "$OUT"
for svc in record delivery; do
  tools/api-types/node_modules/.bin/openapi-typescript "../docs/design/api/${svc}-service-api.yaml" -o "$OUT/${svc}-service.ts"
done
