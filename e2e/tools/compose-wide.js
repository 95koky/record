const { chromium } = require('playwright-core')
const fs = require('fs')
;(async () => {
  const [out, ...imgs] = process.argv.slice(2)
  const html = `<body style="margin:0;background:#888;display:flex;gap:8px">${imgs.map(i => `<img style="width:640px" src="data:image/png;base64,${fs.readFileSync(i).toString('base64')}">`).join('')}</body>`
  const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage({ viewport: { width: 1300, height: 420 } })
  await p.setContent(html); await p.waitForTimeout(300); await p.screenshot({ path: out }); await b.close()
})()
