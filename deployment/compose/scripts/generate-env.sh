#!/usr/bin/env bash
# 배포용 환경파일(.env, env/server.env, env/migrate.env, env/s3.json)을 새 무작위 비밀값으로 만듦.
# - 로컬 개발 .env 의 비밀값은 재사용하지 않음. 카카오 두 값(KAKAO_CLIENT_ID, KAKAO_CLIENT_SECRET)만 루트 .env 에서 옮겨 담음
# - 값은 화면에 출력하지 않음. 파일이 이미 있으면 덮어쓰지 않음(DB 볼륨이 첫 비밀번호를 기억하므로). 덮어쓰려면 --force
# 사용: bash deployment/compose/scripts/generate-env.sh [--force] [--kakao-from 루트/.env 경로]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
KAKAO_FROM="$COMPOSE_DIR/../../.env"
FORCE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --force) FORCE=1 ;;
    --kakao-from) shift; KAKAO_FROM="$1" ;;
    *) echo "알 수 없는 옵션: $1" >&2; exit 2 ;;
  esac
  shift
done

cd "$COMPOSE_DIR"
mkdir -p env
TARGETS=(.env env/server.env env/migrate.env env/s3.json)
if [ "$FORCE" -ne 1 ]; then
  for f in "${TARGETS[@]}"; do
    if [ -e "$f" ]; then echo "이미 있음: $f (덮어쓰려면 --force. 이미 만든 DB 볼륨의 비밀번호는 바뀌지 않음)" >&2; exit 1; fi
  done
fi

rand_hex() { openssl rand -hex "$1" 2>/dev/null || head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
read_kakao() { [ -f "$KAKAO_FROM" ] && grep -E "^$1=" "$KAKAO_FROM" | head -1 | cut -d= -f2- | tr -d '\r' || true; }

DB_NAME=bangjeung
DB_ADMIN_USER=record
DB_ADMIN_PASSWORD=$(rand_hex 16)
REC_APP_PASSWORD=$(rand_hex 16)
DLV_APP_PASSWORD=$(rand_hex 16)
TOKEN_SIGNING_KEY=$(rand_hex 32)
S3_ACCESS_KEY="bangjeung-$(rand_hex 4)"
S3_SECRET_KEY=$(rand_hex 16)
KAKAO_CLIENT_ID=$(read_kakao KAKAO_CLIENT_ID)
KAKAO_CLIENT_SECRET=$(read_kakao KAKAO_CLIENT_SECRET)
if [ -z "$KAKAO_CLIENT_ID" ] || [ -z "$KAKAO_CLIENT_SECRET" ]; then
  echo "경고: $KAKAO_FROM 에서 KAKAO_CLIENT_ID·KAKAO_CLIENT_SECRET 을 찾지 못함. env/server.env 에 직접 채워야 함" >&2
fi

umask 077
cat > .env <<ENVEOF
DB_ADMIN_USER=$DB_ADMIN_USER
DB_ADMIN_PASSWORD=$DB_ADMIN_PASSWORD
DB_NAME=$DB_NAME
REC_APP_PASSWORD=$REC_APP_PASSWORD
DLV_APP_PASSWORD=$DLV_APP_PASSWORD
WEB_PORT=80
HTTPS_PORT=443
ENVEOF

# 견본(env.example/server.env)의 비밀 칸을 채워 실제 파일로 만듦
sed \
  -e "s#^REC_DB_DSN=.*#REC_DB_DSN=postgresql://rec_app:${REC_APP_PASSWORD}@postgres:5432/${DB_NAME}#" \
  -e "s#^DLV_DB_DSN=.*#DLV_DB_DSN=postgresql://dlv_app:${DLV_APP_PASSWORD}@postgres:5432/${DB_NAME}#" \
  -e "s#^TOKEN_SIGNING_KEY=.*#TOKEN_SIGNING_KEY=${TOKEN_SIGNING_KEY}#" \
  -e "s#^KAKAO_CLIENT_ID=.*#KAKAO_CLIENT_ID=${KAKAO_CLIENT_ID}#" \
  -e "s#^KAKAO_CLIENT_SECRET=.*#KAKAO_CLIENT_SECRET=${KAKAO_CLIENT_SECRET}#" \
  -e "s#^AWS_ACCESS_KEY_ID=.*#AWS_ACCESS_KEY_ID=${S3_ACCESS_KEY}#" \
  -e "s#^AWS_SECRET_ACCESS_KEY=.*#AWS_SECRET_ACCESS_KEY=${S3_SECRET_KEY}#" \
  env.example/server.env > env/server.env

sed \
  -e "s#^DB_ADMIN_DSN=.*#DB_ADMIN_DSN=postgresql://${DB_ADMIN_USER}:${DB_ADMIN_PASSWORD}@postgres:5432/${DB_NAME}#" \
  -e "s#^AWS_ACCESS_KEY_ID=.*#AWS_ACCESS_KEY_ID=${S3_ACCESS_KEY}#" \
  -e "s#^AWS_SECRET_ACCESS_KEY=.*#AWS_SECRET_ACCESS_KEY=${S3_SECRET_KEY}#" \
  env.example/migrate.env > env/migrate.env

printf '{"identities":[{"name":"bangjeung","credentials":[{"accessKey":"%s","secretKey":"%s"}],"actions":["Read","Write","List","Tagging","Admin"]}]}' \
  "$S3_ACCESS_KEY" "$S3_SECRET_KEY" > env/s3.json

echo "만든 파일: ${TARGETS[*]} (값은 출력하지 않음, git 미추적)"
