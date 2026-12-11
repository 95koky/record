#!/bin/bash
# 서비스 계정 비밀번호를 환경변수로 주입(값은 파일에 쓰지 않음). DB 볼륨이 비어 있을 때 1회 실행.
# 이후 10-/20- SQL이 역할을 IF NOT EXISTS로 만들므로 여기서 먼저 비밀번호와 함께 생성함.
set -eo pipefail
for pair in "rec_app:${REC_APP_PASSWORD}" "dlv_app:${DLV_APP_PASSWORD}"; do
  role="${pair%%:*}"; pw="${pair#*:}"
  if [ -z "$pw" ]; then echo "비밀번호 누락: $role" >&2; exit 1; fi
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v role="$role" -v pw="$pw" <<'SQL'
CREATE ROLE :"role" LOGIN PASSWORD :'pw';
SQL
done
