#!/usr/bin/env bash
# 랜딩(/), 임차인 프로토타입(/prototype/), 임대인 웹(/landlord/)을 하나의 Netlify 사이트 폴더로 묶음
# 사용: SUPABASE_URL=... SUPABASE_ANON_KEY=... bash deploy/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=deploy/dist
rm -rf "$OUT"; mkdir -p "$OUT/prototype" "$OUT/landlord/images"
cp -r docs/plan/design/landing/site/. "$OUT/"
cp -r docs/plan/design/uiux/prototype-v2/index.html docs/plan/design/uiux/prototype-v2/app.css \
      docs/plan/design/uiux/prototype-v2/app.js docs/plan/design/uiux/prototype-v2/images "$OUT/prototype/"
LW=docs/plan/design/uiux/landlord-web
cp "$LW/site/index.html" "$LW/site/tokens.css" "$LW/project/components/bundle.css" "$LW/project/app/landlord.js" "$OUT/landlord/"
for f in entry room bath window flaw-floor flaw-mold flaw-wall; do
  cp "docs/plan/design/uiux/prototype-v2/images/$f.jpg" "$OUT/landlord/images/"
done
sed -i "s#__SUPABASE_URL__#${SUPABASE_URL}#; s#__SUPABASE_ANON_KEY__#${SUPABASE_ANON_KEY}#" "$OUT/index.html"
py -c "import shutil; shutil.make_archive('deploy/dist', 'zip', 'deploy/dist')"
echo "built: $OUT, deploy/dist.zip"
