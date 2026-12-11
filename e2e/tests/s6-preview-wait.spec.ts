import { test } from '@playwright/test'
import { loginTenant, TENANT, bodyText, rec } from './helpers'
test('GAP-01: 미리보기 화면 — API 끊김 후 충분히 기다리면 오류 안내가 뜨는지', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await loginTenant(ctx, 'tenant-confirmed')
  const page = await ctx.newPage()
  await page.route(/^http:\/\/localhost:\d+\/api\//, (r: any) => r.abort())
  await page.goto(TENANT + '/status/preview'); await page.waitForTimeout(30000)
  const t = (await bodyText(page)).trim()
  rec('GAP-01(미리보기, 30초 대기)', /불러오지 못|다시 시도|연결/.test(t) ? 'PASS' : 'FAIL', `30초 뒤 화면: ${t.slice(0, 120).replace(/\n/g, ' | ')}`)
  await ctx.close()
})
