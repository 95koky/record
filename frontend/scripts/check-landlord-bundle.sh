#!/usr/bin/env bash
# 임대인 웹 번들에 Capacitor 코드가 들어가지 않았는지 검사한다 (HLA 6.1.2, D-03)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
DIR="dist/landlord"
[ -d "$DIR" ] || { echo "ERROR: $DIR 가 없습니다. 먼저 npm run build:landlord 를 실행하세요" >&2; exit 1; }

fail=0
if grep -rIl -E "@capacitor|Capacitor" "$DIR" >/dev/null 2>&1; then
  echo "FAIL: 임대인 번들에 Capacitor 가 들어 있습니다" >&2
  grep -rIl -E "@capacitor|Capacitor" "$DIR" >&2
  fail=1
fi
[ "$fail" -eq 0 ] && echo "OK: 임대인 번들(dist/landlord)에 Capacitor 코드 0건"
exit "$fail"
