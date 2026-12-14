#!/usr/bin/env bash
# compose 스택 재배포 (CI·수동 공용). 사용: bash deployment/compose/scripts/deploy.sh
# env/·.env 는 만들거나 고치지 않음(VM에만 있음). down -v·volume rm 같은 데이터 삭제 명령은 쓰지 않음
set -euo pipefail
cd "$(dirname "$0")/.."                       # deployment/compose
WAIT_TIMEOUT="${WAIT_TIMEOUT:-300}"

echo "== compose 설정 검증"
docker compose config -q

fail() {
  echo "!! 기동 실패 - 상태와 비정상 서비스 로그"
  docker compose ps -a
  docker compose ps -a --format '{{.Service}}|{{.Status}}' \
    | grep -E 'unhealthy|Restarting|starting|Exited \([1-9]' | cut -d'|' -f1 \
    | while read -r svc; do
        echo "---- $svc"
        docker compose logs --no-log-prefix --tail=100 "$svc"
      done
  exit 1
}

# 이미 unhealthy인 컨테이너는 이미지가 같으면 up이 재생성하지 않고 의존 서비스 기동을 막으므로 먼저 제거
# (컨테이너만 제거, 볼륨·데이터 유지 → 아래 up이 의존 순서대로 다시 생성)
mapfile -t BAD < <(docker compose ps --format '{{.Service}}|{{.Status}}' | grep 'unhealthy' | cut -d'|' -f1 || true)
if [ "${#BAD[@]}" -gt 0 ]; then
  echo "== 비정상 컨테이너 제거 후 재생성: ${BAD[*]}"
  docker compose rm -s -f "${BAD[@]}"
fi

echo "== 이미지 빌드 + 재기동 (healthy 대기 최대 ${WAIT_TIMEOUT}초)"
docker compose up -d --build --remove-orphans --wait --wait-timeout "$WAIT_TIMEOUT" || fail

docker compose ps --format '{{.Service}} {{.Status}}'
echo "== 사용하지 않는 이미지 정리 (볼륨은 유지)"
docker image prune -f >/dev/null
echo "== 배포 완료: $(git rev-parse --short HEAD)"
