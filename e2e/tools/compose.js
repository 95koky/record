// 사용: node tools/compose.js 출력이름 왼쪽.png 오른쪽.png [...] — 이미지를 가로로 이어 붙임(눈으로 비교하기 위한 보조 도구)
const { chromium } = require('playwright-core')
const fs = require('fs'), path = require('path')
;(async () => {
  const [out, ...imgs] = process.argv.slice(2)
  const html = `<body style="margin:0;background:#888;display:flex;gap:8px;align-items:flex-start">${imgs.map(i => `<img style="height:844px" src="data:image/png;base64,${fs.readFileSync(i).toString('base64')}">`).join('')}</body>`
  const b = await chromium.launch({ channel: 'chrome' })
  const p = await b.newPage({ viewport: { width: 400 * imgs.length, height: 844 } })
  await p.setContent(html); await p.waitForTimeout(300)
  await p.screenshot({ path: out }); await b.close()
})()
