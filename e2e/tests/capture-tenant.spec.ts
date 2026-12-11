import { test } from '@playwright/test'
import fs from 'node:fs'
import { loginTenant, TENANT, SHOT, collect } from './helpers'

// 화면 상태 재현용 캡처(판정은 사람이 눈으로 함). 결과 글은 .temp/coverage/final-texts.json
const out: Record<string, { url: string; text: string; errs: string[] }> = {}
const plan: { id: string; who: string | null; path: string; click?: string[] }[] = [
  { id: 'welcome', who: null, path: '/welcome' },
  { id: 'house', who: 'tenant-empty', path: '/house' },
  { id: 'guide', who: 'tenant-empty', path: '/guide' },
  { id: 'home3', who: 'tenant-draft', path: '/record' },
  { id: 'camera', who: 'tenant-draft', path: '/record/shoot/ROOM' },
  { id: 'camerakitchen', who: 'tenant-draft', path: '/record/shoot/KITCHEN' },
  { id: 'detail', who: 'tenant-draft', path: '/record/shoot/ROOM/detail' },
  { id: 'review', who: 'tenant-draft', path: '/record/review' },
  { id: 'sealed', who: 'tenant-confirmed', path: '/record/sealed' },
  { id: 'message', who: 'tenant-confirmed', path: '/share' },
  { id: 'status', who: 'tenant-confirmed', path: '/status' },
  { id: 'status2', who: 'tenant-moveout', path: '/status' },
  { id: 'archive', who: 'tenant-confirmed', path: '/archive' },
  { id: 'addrec', who: 'tenant-confirmed', path: '/archive/add' },
  { id: 'settings', who: 'tenant-confirmed', path: '/settings' },
  { id: 'outhome', who: 'tenant-moving-out', path: '/moveout' },
  { id: 'outcam', who: 'tenant-moving-out', path: '/moveout/shoot/ENTRANCE' },
  { id: 'compare', who: 'tenant-moveout', path: '/compare/ENTRANCE' },
  { id: 'compare-room', who: 'tenant-moveout', path: '/compare/ROOM' },
  { id: 'preview', who: 'tenant-confirmed', path: '/status/preview' },
]
for (const p of plan) {
  test(`cap ${p.id}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    if (p.who) await loginTenant(ctx, p.who)
    const page = await ctx.newPage()
    const bag = collect(page)
    await page.goto(TENANT + p.path)
    await page.waitForTimeout(3000)
    await page.screenshot({ path: SHOT('coverage', `SCR-${p.id}-dev-final`) })
    out[p.id] = { url: page.url().replace(TENANT, ''), text: (await page.locator('body').innerText()).slice(0, 1500), errs: [...bag.http, ...bag.consoleErrors, ...bag.pageErrors] }
    fs.writeFileSync(SHOT('coverage', 'final-texts').replace('.png', '.json'), JSON.stringify(out, null, 1))
    await ctx.close()
  })
}
