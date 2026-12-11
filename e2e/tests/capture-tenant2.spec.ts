import { test } from '@playwright/test'
import fs from 'node:fs'
import { loginTenant, TENANT, SHOT, spa, bodyText } from './helpers'

const out: Record<string, string> = {}
const save = (id: string, t: string) => { out[id] = t.slice(0, 1800); fs.writeFileSync(SHOT('coverage', 'final2-texts').replace('.png', '.json'), JSON.stringify(out, null, 1)) }

test('draft flow states', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await loginTenant(ctx, 'tenant-draft')
  const page = await ctx.newPage()
  await page.goto(TENANT + '/record'); await page.waitForTimeout(2500)
  await page.getByText('방(거실 포함)').first().click(); await page.waitForTimeout(2000)
  await page.screenshot({ path: SHOT('coverage', 'SCR-camera-dev-final2') }); save('camera-room', await bodyText(page))
  await page.getByRole('button', { name: /먼저 볼 곳|도움|안내/ }).first().click().catch(() => {})
  await page.waitForTimeout(800); await page.screenshot({ path: SHOT('coverage', 'SCR-camAsheet-dev-final2') }); save('camAsheet', await bodyText(page))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  await spa(page, '/record/shoot/ROOM?step=check'); await page.screenshot({ path: SHOT('coverage', 'SCR-spacecheck-dev-final2') }); save('spacecheck-room', await bodyText(page))
  await spa(page, '/record/shoot/ROOM/detail'); await page.screenshot({ path: SHOT('coverage', 'SCR-detail-dev-final2') }); save('detail', await bodyText(page))
  await spa(page, '/record/review'); await page.screenshot({ path: SHOT('coverage', 'SCR-review-dev-final2') }); save('review', await bodyText(page))
  await page.screenshot({ path: SHOT('coverage', 'SCR-review-dev-final2-full'), fullPage: true })
  await spa(page, '/record/shoot/KITCHEN'); await page.screenshot({ path: SHOT('coverage', 'SCR-camerakitchen-dev-final2') }); save('kitchen', await bodyText(page))
  await spa(page, '/record/shoot/KITCHEN?step=check'); await page.screenshot({ path: SHOT('coverage', 'SCR-kitchencheck-dev-final2') }); save('kitchen-check', await bodyText(page))
  await ctx.close()
})
