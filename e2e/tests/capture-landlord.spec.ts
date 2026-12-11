import { test } from '@playwright/test'
import fs from 'node:fs'
import { loginLandlord, LANDLORD, LINK, SHOT, bodyText, collect } from './helpers'

const out: Record<string, { url: string; text: string; errs: string[] }> = {}
const save = (id: string, url: string, t: string, errs: string[]) => { out[id] = { url, text: t.slice(0, 2200), errs }; fs.writeFileSync(SHOT('coverage', 'final-landlord-texts').replace('.png', '.json'), JSON.stringify(out, null, 1)) }

async function visit(browser: any, id: string, who: string | null, path: string, vp = { width: 390, height: 844 }, after?: (p: any) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: vp })
  if (who) await loginLandlord(ctx, who)
  const page = await ctx.newPage(); const bag = collect(page)
  await page.goto(LANDLORD + path); await page.waitForTimeout(2500)
  if (after) await after(page)
  await page.screenshot({ path: SHOT('coverage', `LL-${id}-dev-final`) })
  save(id, page.url().replace(LANDLORD, '').replace(/seed-link-[a-z0-9-]+/g, '{link}'), await bodyText(page), [...bag.http, ...bag.consoleErrors, ...bag.pageErrors])
  await ctx.close()
}

test('landlord screens', async ({ browser }) => {
  await visit(browser, 'link', null, `/l/${LINK('2')}`)
  await visit(browser, 'link-desktop', null, `/l/${LINK('2')}`, { width: 1280, height: 800 })
  await visit(browser, 'linkphone', null, `/l/${LINK('2')}`, { width: 390, height: 844 }, async p => { await p.getByText('전화번호로 로그인').first().click(); await p.waitForTimeout(800) })
  await visit(browser, 'blocked-other', 'landlord-b', `/l/${LINK('2')}?login=ok`)
  await visit(browser, 'blocked-unavailable', 'landlord-b', `/l/${LINK('41')}?login=ok`)
  await visit(browser, 'unavailable-nologin', null, `/l/${LINK('41')}`)
  await visit(browser, 'view', 'landlord-a', `/l/${LINK('2')}?login=ok`)
  await visit(browser, 'view-desktop', 'landlord-a', `/l/${LINK('2')}?login=ok`, { width: 1280, height: 800 })
  await visit(browser, 'respond', 'landlord-a', `/l/${LINK('2')}?login=ok`, undefined, async p => { await p.getByText(/확인 남기러 가기/).first().click(); await p.waitForTimeout(1800) })
  await visit(browser, 'view-l3', 'landlord-a', `/l/${LINK('3')}?login=ok`)
  await visit(browser, 'loginfail', null, `/l/${LINK('2')}?login=fail`)
  await visit(browser, 'badlink', null, `/l/short`)
})
