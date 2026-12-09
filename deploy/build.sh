#!/usr/bin/env bash
# 랜딩(/)과 프로토타입(/prototype/)을 하나의 Netlify 사이트 폴더로 묶음
# 사용: SUPABASE_URL=... SUPABASE_ANON_KEY=... bash deploy/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=deploy/dist
rm -rf "$OUT"; mkdir -p "$OUT/prototype"
cp -r docs/plan/design/landing/site/. "$OUT/"
cp -r docs/plan/design/uiux/prototype-v2/index.html docs/plan/design/uiux/prototype-v2/app.css \
      docs/plan/design/uiux/prototype-v2/app.js docs/plan/design/uiux/prototype-v2/images "$OUT/prototype/"
sed -i "s#__SUPABASE_URL__#${SUPABASE_URL}#; s#__SUPABASE_ANON_KEY__#${SUPABASE_ANON_KEY}#" "$OUT/index.html"
py -c "import shutil; shutil.make_archive('deploy/dist', 'zip', 'deploy/dist')"
echo "built: $OUT, deploy/dist.zip"
