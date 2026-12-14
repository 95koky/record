#!/usr/bin/env bash
# 루트 .env 에서 프런트엔드가 읽는 공개 설정(frontend/public/runtime-env.js)을 만든다.
# 비밀값(KAKAO_CLIENT_SECRET, TOKEN_SIGNING_KEY, DB 접속 정보, 웹훅 주소)은 읽지도 쓰지도 않는다.
# .env 가 없어도 기본값으로 동작한다. 사용법: bash tools/generate-runtime-env.sh [.env 경로]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="${1:-$PROJECT_ROOT/.env}"
OUTPUT_DIR="$PROJECT_ROOT/frontend/public"
OUTPUT_FILE="$OUTPUT_DIR/runtime-env.js"

if [ ! -f "$ENV_FILE" ]; then
  echo "WARN: .env 가 없어 기본값을 씁니다 ($ENV_FILE)"
fi

# 같은 이름이 셸 환경변수에 있으면 그것이 먼저, 없으면 .env, 그것도 없으면 기본값
get_env() {
  local key="$1" default="$2" value=""
  if [ -n "${!key:-}" ]; then
    echo "${!key}"
    return
  fi
  if [ -f "$ENV_FILE" ]; then
    value=$(grep -E "^${key}=" "$ENV_FILE" 2>/dev/null | head -1 | cut -d'=' -f2- | tr -d '\r' || true)
  fi
  echo "${value:-$default}"
}

# JS 문자열에 넣기 전에 \ 와 " 를 막는다
js_escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'
}

API_MODE=$(get_env "API_MODE" "mock")
PRISM_RECORD_PORT=$(get_env "PRISM_RECORD_PORT" "4010")
PRISM_DELIVERY_PORT=$(get_env "PRISM_DELIVERY_PORT" "4011")
SERVER_PORT=$(get_env "SERVER_PORT" "8000")
APP_ENV=$(get_env "APP_ENV" "development")
API_GROUP=$(get_env "API_GROUP" "/api")
# 같은 출처(빈 값)면 개발 프록시(/api)가 받아 보낸다. 안드로이드 앱(https://localhost)은 서버 주소를 넣는다
API_ORIGIN=$(get_env "API_ORIGIN" "")
KAKAO_CLIENT_ID=$(get_env "KAKAO_CLIENT_ID" "")
KAKAO_APP_REDIRECT_URI=$(get_env "KAKAO_APP_REDIRECT_URI" "")
# 문의 창구(공개 이메일 주소나 채널 주소). 비밀값이 아니며 비우면 앱이 "준비하고 있어요"를 보여 줌
INQUIRY_CONTACT=$(get_env "INQUIRY_CONTACT" "")

case "$API_MODE" in
  mock|server) ;;
  *) echo "ERROR: API_MODE 는 mock 또는 server 여야 합니다 (현재 '$API_MODE')" >&2; exit 1 ;;
esac

# 서비스별 HOST: 기록 서비스(RECORD)와 전달확인 서비스(DELIVERY).
# 서버가 하나(포트 8000)라 두 값은 같은 API_ORIGIN 이다. 개발 중 경로 분기(Mock 은 4010/4011, 실서버는 8000)는
# frontend/vite.config.ts 의 프록시가 같은 설정값을 읽어 처리한다.
mkdir -p "$OUTPUT_DIR"
cat > "$OUTPUT_FILE" <<JS
// tools/generate-runtime-env.sh 가 만든 파일입니다. 직접 고치지 않습니다(.gitignore 대상).
window.__runtime_config__ = {
  APP_ENV: "$(js_escape "$APP_ENV")",
  API_GROUP: "$(js_escape "$API_GROUP")",
  API_MODE: "$(js_escape "$API_MODE")",
  RECORD_HOST: "$(js_escape "$API_ORIGIN")",
  DELIVERY_HOST: "$(js_escape "$API_ORIGIN")",
  KAKAO_CLIENT_ID: "$(js_escape "$KAKAO_CLIENT_ID")",
  KAKAO_APP_REDIRECT_URI: "$(js_escape "$KAKAO_APP_REDIRECT_URI")",
  INQUIRY_CONTACT: "$(js_escape "$INQUIRY_CONTACT")"
};
JS

if [ "$API_MODE" = "mock" ]; then
  echo "OK: $OUTPUT_FILE 생성 (API_MODE=mock, 기록=:${PRISM_RECORD_PORT} 전달확인=:${PRISM_DELIVERY_PORT}, 프록시 기준)"
else
  echo "OK: $OUTPUT_FILE 생성 (API_MODE=server, 서버=:${SERVER_PORT}, 프록시 기준)"
fi
