#!/usr/bin/env bash
# 로컬 개발용 루트 .env 생성 스크립트.
# .env.example을 복사한 뒤, 이 PC에서만 쓰는 비밀(DB 비밀번호 3개, 로그인 서명 키)을 무작위로 채움.
# 외부 서비스 비밀(카카오, 알림 주소 등)은 가짜 값을 넣지 않고 비워 둠.
# 값은 화면에 출력하지 않음. 이미 .env가 있으면 덮어쓰지 않고 종료함.
#
# 사용법:
#   tools/make-local-env.sh                  # 새 무작위 값으로 생성
#   tools/make-local-env.sh <시드 env 파일>  # 시드 파일의 DB_ADMIN_PASSWORD, REC_APP_PASSWORD,
#                                            # DLV_APP_PASSWORD를 그대로 사용(이미 떠 있는 DB와 맞출 때)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXAMPLE="$ROOT/.env.example"
TARGET="$ROOT/.env"
SEED="${1:-}"

if [ -e "$TARGET" ]; then
  echo ".env가 이미 있어 덮어쓰지 않음: $TARGET" >&2
  exit 0
fi
[ -f "$EXAMPLE" ] || { echo ".env.example이 없음: $EXAMPLE" >&2; exit 1; }
command -v openssl >/dev/null || { echo "openssl이 필요함" >&2; exit 1; }

# 시드 파일에서 키 하나의 값을 읽음(없으면 빈 값). 값은 변수에만 담고 출력하지 않음.
seed_value() {
  { grep -E "^$1=" "$SEED" || true; } | tail -n 1 | cut -d= -f2-
}

if [ -n "$SEED" ]; then
  [ -f "$SEED" ] || { echo "시드 파일이 없음: $SEED" >&2; exit 1; }
  DB_ADMIN_PASSWORD="$(seed_value DB_ADMIN_PASSWORD)"
  REC_APP_PASSWORD="$(seed_value REC_APP_PASSWORD)"
  DLV_APP_PASSWORD="$(seed_value DLV_APP_PASSWORD)"
  if [ -z "$DB_ADMIN_PASSWORD" ] || [ -z "$REC_APP_PASSWORD" ] || [ -z "$DLV_APP_PASSWORD" ]; then
    echo "시드 파일에 DB 비밀번호 3개가 모두 있어야 함" >&2
    exit 1
  fi
else
  # hex만 사용함(base64의 / + = 문자는 접속 주소를 깨뜨림)
  DB_ADMIN_PASSWORD="$(openssl rand -hex 16)"
  REC_APP_PASSWORD="$(openssl rand -hex 16)"
  DLV_APP_PASSWORD="$(openssl rand -hex 16)"
fi
TOKEN_SIGNING_KEY="$(openssl rand -hex 32)"

DB_NAME_VALUE="$(grep -E '^DB_NAME=' "$EXAMPLE" | cut -d= -f2-)"
DB_PORT_VALUE="$(grep -E '^DB_PORT=' "$EXAMPLE" | cut -d= -f2-)"
DB_ADMIN_USER_VALUE="$(grep -E '^DB_ADMIN_USER=' "$EXAMPLE" | cut -d= -f2-)"

umask 077
TMP="$(mktemp "$ROOT/.env.tmp.XXXXXX")"
trap 'rm -f "$TMP"' EXIT

# 값에 특수문자가 없으므로(hex) awk 치환으로 충분함. 값은 환경변수로 넘겨 명령줄에 남기지 않음.
DB_ADMIN_PASSWORD="$DB_ADMIN_PASSWORD" REC_APP_PASSWORD="$REC_APP_PASSWORD" \
DLV_APP_PASSWORD="$DLV_APP_PASSWORD" TOKEN_SIGNING_KEY="$TOKEN_SIGNING_KEY" \
DB_NAME_VALUE="$DB_NAME_VALUE" DB_PORT_VALUE="$DB_PORT_VALUE" DB_ADMIN_USER_VALUE="$DB_ADMIN_USER_VALUE" \
awk '
  BEGIN { FS = "="; OFS = "=" }
  /^DB_ADMIN_PASSWORD=/ { print "DB_ADMIN_PASSWORD", ENVIRON["DB_ADMIN_PASSWORD"]; next }
  /^REC_APP_PASSWORD=/  { print "REC_APP_PASSWORD", ENVIRON["REC_APP_PASSWORD"]; next }
  /^DLV_APP_PASSWORD=/  { print "DLV_APP_PASSWORD", ENVIRON["DLV_APP_PASSWORD"]; next }
  /^TOKEN_SIGNING_KEY=/ { print "TOKEN_SIGNING_KEY", ENVIRON["TOKEN_SIGNING_KEY"]; next }
  /^REC_DB_DSN=/ {
    print "REC_DB_DSN", "postgresql://rec_app:" ENVIRON["REC_APP_PASSWORD"] "@localhost:" ENVIRON["DB_PORT_VALUE"] "/" ENVIRON["DB_NAME_VALUE"]; next }
  /^DLV_DB_DSN=/ {
    print "DLV_DB_DSN", "postgresql://dlv_app:" ENVIRON["DLV_APP_PASSWORD"] "@localhost:" ENVIRON["DB_PORT_VALUE"] "/" ENVIRON["DB_NAME_VALUE"]; next }
  /^DB_ADMIN_DSN=/ {
    print "DB_ADMIN_DSN", "postgresql://" ENVIRON["DB_ADMIN_USER_VALUE"] ":" ENVIRON["DB_ADMIN_PASSWORD"] "@localhost:" ENVIRON["DB_PORT_VALUE"] "/" ENVIRON["DB_NAME_VALUE"]; next }
  { print }
' "$EXAMPLE" > "$TMP"

chmod 600 "$TMP"
mv "$TMP" "$TARGET"
trap - EXIT
echo ".env 생성 완료(값은 출력하지 않음): $TARGET"
