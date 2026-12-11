#!/usr/bin/env bash
# 행위 계약 테스트 구조 정합성 검증(설계 시퀀스 puml <-> spec.ts 1:1 대응)
#
# 규칙(가이드 design-contract-compile.md "구조 정합성 자동 검증 스크립트"):
#   1) puml 파일 수 >= 최상위 describe 블록 수(파일마다 describe 1개)
#   2) 파일별 alt + else 키워드 수 = it() 수(정확히 1:1). 이것이 합격 판정 기준임
# opt / loop 수는 참고 출력일 뿐 판정에 쓰지 않음. opt·loop 내용은 관련 분기 it의 단언이나 주석으로 접어 넣음.
# 제외 규칙: api-schema.spec.ts는 시퀀스 분기가 아니라 API 응답 스키마 확인용이라 분기 수 계산에서 뺌.
#   대신 yaml의 operationId가 모두 describe 이름으로 들어 있는지 따로 확인함.
# 짝 찾기: puml 이름에서 spec 경로를 만들어 [ -f ]로 확인함(한글 정규화 차이를 문자열 비교로 피함).
#   record-X.puml -> record-service/X.spec.ts, delivery-X.puml -> delivery-service/X.spec.ts, NN-X.puml -> integration/NN-X.spec.ts
#   (outer는 같은 이름이 없으면 번호 NN-이 같은 spec으로 짝지음. delivery inner는 같은 이름이 없으면 spec 안에 적힌 `inner/{puml 이름}.puml` 문구로 찾음)
#
# 사용: bash verify-structure.sh          (record 몫 + 전체 출력. 종료 코드는 record 몫 결과만 반영)
#       bash verify-structure.sh --strict (전체 범위 불일치도 실패로 처리)
set -u
cd "$(dirname "$0")"
ROOT="$(cd ../.. && pwd)"
SEQ="$ROOT/docs/design/sequence"
API="$ROOT/docs/design/api"
STRICT=0; [ "${1:-}" = "--strict" ] && STRICT=1

count_branch_alt_else() { grep -cE '^[[:space:]]*(alt|else)([[:space:]]|$)' "$1" || true; }
count_branch_all()      { grep -cE '^[[:space:]]*(alt|else|opt|loop)([[:space:]]|$)' "$1" || true; }
count_it()              { grep -cE '^[[:space:]]*it\(' "$1" || true; }
count_describe_top()    { grep -cE '^describe\(' "$1" || true; }

spec_for() { # $1=puml 경로
  local base; base="$(basename "$1" .puml)"
  case "$1" in
    */inner/record-*)   echo "record-service/${base#record-}.spec.ts" ;;
    */inner/delivery-*)
      # 같은 이름 우선, 없으면 spec 머리 주석의 원본 puml 이름으로 찾음(영문 이름을 쓴 경우)
      if [ -f "delivery-service/${base#delivery-}.spec.ts" ]; then echo "delivery-service/${base#delivery-}.spec.ts"
      else
        local hit; hit=$(grep -lF "inner/${base}.puml" delivery-service/*.spec.ts 2>/dev/null | grep -v api-schema | head -1)
        echo "${hit:-delivery-service/${base#delivery-}.spec.ts}"
      fi ;;
    */outer/*)
      # 같은 이름 우선, 없으면 번호(NN-)가 같은 spec(다른 에이전트가 영문 이름을 쓴 경우)
      if [ -f "integration/${base}.spec.ts" ]; then echo "integration/${base}.spec.ts"
      else
        local alt; alt=$(ls integration/"${base%%-*}"-*.spec.ts 2>/dev/null | head -1)
        echo "${alt:-integration/${base}.spec.ts}"
      fi ;;
  esac
}

SCOPE_FAIL=0
# $1=라벨, 나머지=puml 경로 목록. 결과는 전역 변수 T_*에 누적, 불일치는 SCOPE_FAIL=1
check_scope() {
  local label="$1"; shift
  local n_puml=0 n_spec=0 n_missing=0 n_describe=0 sum_alt_else=0 sum_all=0 sum_it=0 bad=0
  echo "=== [$label] ==="
  printf "%-44s %8s %8s %6s %9s  %s\n" "시퀀스" "alt+else" "(참고)전체" "it" "describe" "결과"
  local f spec ae al it de res
  for f in "$@"; do
    n_puml=$((n_puml+1))
    spec="$(spec_for "$f")"
    if [ ! -f "$spec" ]; then
      printf "%-44s %8s %8s %6s %9s  %s\n" "$(basename "$f")" "-" "-" "-" "-" "MISSING($spec)"
      n_missing=$((n_missing+1)); bad=1; continue
    fi
    ae=$(count_branch_alt_else "$f"); al=$(count_branch_all "$f"); it=$(count_it "$spec"); de=$(count_describe_top "$spec")
    n_spec=$((n_spec+1)); n_describe=$((n_describe+de))
    sum_alt_else=$((sum_alt_else+ae)); sum_all=$((sum_all+al)); sum_it=$((sum_it+it))
    res=OK
    if [ "$ae" -ne "$it" ]; then res="FAIL(alt+else $ae != it $it)"; bad=1; fi
    if [ "$de" -ne 1 ]; then res="$res FAIL(describe $de)"; bad=1; fi
    printf "%-44s %8s %8s %6s %9s  %s\n" "$(basename "$f")" "$ae" "$al" "$it" "$de" "$res"
  done
  echo "--- puml $n_puml개, spec 있음 $n_spec개, spec 없음 $n_missing개"
  echo "--- 규칙1 puml 수 >= describe 수: $n_puml >= $n_describe -> $([ "$n_puml" -ge "$n_describe" ] && echo OK || echo FAIL)"
  echo "--- 규칙2 분기 수 = it 수: alt+else=$sum_alt_else, it=$sum_it (참고: opt·loop 포함 $sum_all) -> $([ "$sum_alt_else" -eq "$sum_it" ] && [ "$n_missing" -eq 0 ] && echo OK || echo FAIL)"
  [ "$n_puml" -ge "$n_describe" ] || bad=1
  SCOPE_FAIL=$bad
}

check_api() { # $1=서비스 폴더, $2=yaml
  local svc="$1" yaml="$2" f="$1/api-schema.spec.ts" ops op missing=0 total=0 its
  echo "=== [API 응답 스키마: $svc] (api-schema.spec.ts는 분기 수 계산에서 제외) ==="
  if [ ! -f "$f" ]; then echo "MISSING($f)"; return 1; fi
  ops=$(grep -E '^[[:space:]]+operationId:' "$yaml" | awk '{print $2}')
  for op in $ops; do
    total=$((total+1))
    grep -qF "$op" "$f" || { echo "operationId 누락: $op"; missing=$((missing+1)); }
  done
  its=$(count_it "$f")
  echo "--- yaml operationId $total개, 누락 $missing개, api-schema it $its개 -> $([ "$missing" -eq 0 ] && echo OK || echo FAIL)"
  [ "$missing" -eq 0 ]
}

RECORD_PUMLS=( "$SEQ"/inner/record-*.puml "$SEQ"/outer/01-*.puml "$SEQ"/outer/02-*.puml "$SEQ"/outer/03-*.puml "$SEQ"/outer/04-*.puml "$SEQ"/outer/09-*.puml )
ALL_PUMLS=( "$SEQ"/inner/*.puml "$SEQ"/outer/*.puml )

FAIL=0
check_scope "record 몫: inner record-* + outer 01~04,09" "${RECORD_PUMLS[@]}"
[ "$SCOPE_FAIL" -eq 0 ] || FAIL=1
check_api record-service "$API/record-service-api.yaml" || FAIL=1
echo
check_scope "전체 범위: docs/design/sequence/**/*.puml" "${ALL_PUMLS[@]}"
ALL_FAIL=$SCOPE_FAIL
if [ -f delivery-service/api-schema.spec.ts ] || [ -d delivery-service ]; then
  check_api delivery-service "$API/delivery-service-api.yaml" || ALL_FAIL=1
fi

echo
echo "결과: record 몫 $([ "$FAIL" -eq 0 ] && echo PASS || echo FAIL), 전체 $([ "$ALL_FAIL" -eq 0 ] && echo PASS || echo 'FAIL(다른 에이전트 몫 파일 미완성 가능)')"
[ "$STRICT" -eq 1 ] && [ "$ALL_FAIL" -ne 0 ] && FAIL=1
exit "$FAIL"
