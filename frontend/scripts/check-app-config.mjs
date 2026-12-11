// 안드로이드 앱 번들을 만들기 전에 공개 설정이 서버 모드인지 확인한다(PO-11).
// 앱 번들은 설정 파일(runtime-env.js)을 그대로 구워 넣으므로, mock 모드이거나 서버 주소가 비면
// 서버에 붙지 않는 앱이 만들어진다. 그런 설정이면 빌드를 멈춘다.
// 사용법: node scripts/check-app-config.mjs [설정 파일 경로]  (기본: public/runtime-env.js)
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const file = resolve(process.argv[2] ?? `${root}/public/runtime-env.js`)

function fail(message) {
  console.error(`ERROR: 앱 빌드를 멈춥니다. ${message}`)
  console.error('  앱 번들은 서버 모드로 만들어야 합니다: API_MODE=server 와 API_ORIGIN(서버 https 주소)을 넣고')
  console.error('  bash tools/generate-runtime-env.sh 를 먼저 실행한 뒤 npm run build:app 을 실행하세요.')
  process.exit(1)
}

if (!existsSync(file)) fail(`공개 설정 파일이 없습니다 (${file}).`)

const text = readFileSync(file, 'utf8')
const read = (key) => new RegExp(`${key}\\s*:\\s*"([^"]*)"`).exec(text)?.[1]

const mode = read('API_MODE')
if (mode !== 'server') fail(`API_MODE 가 server 가 아닙니다 (현재 '${mode ?? '없음'}').`)

for (const key of ['RECORD_HOST', 'DELIVERY_HOST']) {
  const value = read(key) ?? ''
  // 앱은 https://localhost 에서 돌아 http 서버로 보내는 요청은 브라우저가 막는다. https 만 통과시킨다
  if (!/^https:\/\/[^\s/]+/.test(value)) fail(`${key} 가 비었거나 https 주소가 아닙니다. API_ORIGIN 을 https 서버 주소로 넣으세요.`)
}

console.log(`OK: 앱 번들 설정 확인 (API_MODE=server, 서버 주소 있음) - ${file}`)
