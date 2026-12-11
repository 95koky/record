import { test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import fs from 'node:fs'
import { loginTenant, loginLandlord, TENANT, LANDLORD, LINK, SHOT, bodyText, collect, rec, reseed, spa } from './helpers'

test.setTimeout(900_000)
type P = { id: string; app: 't' | 'l'; who: string | null; path: string }
const PAGES: P[] = [
  { id: 'welcome', app: 't', who: null, path: '/welcome' },
  { id: 'house', app: 't', who: 'tenant-empty', path: '/house' },
  { id: 'guide', app: 't', who: 'tenant-empty', path: '/guide' },
  { id: 'record(draft)', app: 't', who: 'tenant-draft', path: '/record' },
  { id: 'shoot', app: 't', who: 'tenant-draft', path: '/record/shoot/KITCHEN' },
  { id: 'share', app: 't', who: 'tenant-confirmed', path: '/share' },
  { id: 'status', app: 't', who: 'tenant-confirmed', path: '/status' },
  { id: 'archive', app: 't', who: 'tenant-confirmed', path: '/archive' },
  { id: 'archive/add', app: 't', who: 'tenant-confirmed', path: '/archive/add' },
  { id: 'settings', app: 't', who: 'tenant-confirmed', path: '/settings' },
  { id: 'moveout', app: 't', who: 'tenant-moving-out', path: '/moveout' },
  { id: 'compare', app: 't', who: 'tenant-moveout', path: '/compare/ROOM' },
  { id: 'preview', app: 't', who: 'tenant-confirmed', path: '/status/preview' },
  { id: 'L link', app: 'l', who: null, path: `/l/${LINK('2')}` },
  { id: 'L record', app: 'l', who: 'landlord-a', path: `/l/${LINK('2')}?login=ok` },
  { id: 'L respond', app: 'l', who: 'landlord-a', path: `/l/${LINK('2')}/respond` },
  { id: 'L done', app: 'l', who: 'landlord-a', path: `/l/${LINK('3')}/done` },
  { id: 'L blocked', app: 'l', who: 'landlord-b', path: `/l/${LINK('2')}?login=ok` },
]
const base = (p: P) => (p.app === 't' ? TENANT : LANDLORD)
async function open(browser: any, p: P, vp = { width: 390, height: 844 }, before?: (pg: any) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: vp, permissions: ['camera'] })
  if (p.who) await (p.app === 't' ? loginTenant(ctx, p.who) : loginLandlord(ctx, p.who))
  const page = await ctx.newPage(); const bag = collect(page)
  const reqs: string[] = []; page.on('request', (r: any) => { if (!/^https?:\/\/localhost/.test(r.url()) && !/\.s3\.amazonaws\.com/.test(r.url()) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) reqs.push(r.url().slice(0, 120)) })
  if (before) await before(page)
  await page.goto(base(p) + p.path); await page.waitForTimeout(2800)
  return { ctx, page, bag, reqs }
}

test('TC-42/GAP-06/GAP-07: 전 화면 글 점검(금지 문구, 개발 도구, undefined·NaN, 외부 요청)', async ({ browser }) => {
  const FORBID = /(법적 효력|증거력|법적 증거|보장합니다|승인|반드시 돌려받|공제를 막|100% )/
  const DEV = /(시험용|mock|Mock|devtools|TODO|skeleton|개발 중|ScreenSkeleton|localhost)/
  const BAD = /(undefined|NaN|Invalid Date|\[object|null\b|\b2[4-9]:\d\d|\d{1,2}:6\d)/
  const forbid: string[] = [], dev: string[] = [], bad: string[] = [], ext: string[] = [], errs: string[] = []
  for (const p of PAGES) {
    const { ctx, page, bag, reqs } = await open(browser, p)
    const t = await bodyText(page)
    if (FORBID.test(t)) forbid.push(`${p.id}: ${(t.match(FORBID) || [''])[0]}`)
    const d = t.split('\n').filter(l => DEV.test(l) && !/localhost:3001\/l\//.test(l)); if (d.length) dev.push(`${p.id}: ${d.slice(0, 2).join(' / ')}`)
    if (BAD.test(t)) bad.push(`${p.id}: ${(t.match(BAD) || [''])[0]}`)
    if (reqs.length) ext.push(`${p.id}: ${reqs.slice(0, 3).join(', ')}`)
    const e = [...bag.pageErrors, ...bag.consoleErrors.filter(x => !/Failed to load resource/.test(x))]; if (e.length) errs.push(`${p.id}: ${e.slice(0, 2).join(' / ')}`)
    if (bag.consoleErrors.some(x => /Failed to load resource/.test(x)) && bag.http.length === 0) errs.push(`${p.id}: 리소스 404(API 아님) ${bag.consoleErrors.filter(x => /Failed to load resource/.test(x)).length}건`)
    await ctx.close()
  }
  rec('TC-42(금지 문구)', forbid.length === 0 ? 'PASS' : 'FAIL', forbid.length ? forbid.join('; ') : `${PAGES.length}개 화면에서 법적 증거력 보장·불안 문구 0건`)
  rec('GAP-07(undefined·NaN·시각 이상)', bad.length === 0 ? 'PASS' : 'FAIL', bad.length ? bad.join('; ') : `${PAGES.length}개 화면 글에서 undefined·NaN·Invalid Date·24시 이상 0건`)
  rec('GAP-06(개발 도구·시험용 문구)', dev.length === 0 ? 'PASS' : 'FAIL', dev.length ? dev.join('; ') : '없음')
  rec('GAP-05(외부 요청)', ext.length === 0 ? 'PASS' : 'FAIL', ext.length ? ext.join('; ') : 'localhost 밖으로 나가는 요청 0건(외부 글꼴·CDN 없음). 단, 사진 읽기 주소(S3)는 설계상 정상이라 제외')
  rec('콘솔 오류', errs.length === 0 ? 'PASS' : 'FAIL', errs.length ? errs.join('; ') : '페이지 오류·콘솔 오류 0건')
})

test('GAP-06: 앱 시작 주소(/)와 임대인 루트(/)에 개발용 화면 목록이 보이는지', async ({ browser }) => {
  for (const [label, who, app] of [['임차인(로그인함)', 'tenant-confirmed', 't'], ['임차인(로그인 안 함)', null, 't'], ['임대인', null, 'l']] as const) {
    const { ctx, page } = await open(browser, { id: 'root', app, who, path: '/' })
    const t = await bodyText(page); const links = await page.locator('a').count()
    const devList = /T-0\d|L-0\d|화면 목록|개발 중/.test(t)
    rec(`GAP-06(루트 / ${label})`, devList ? 'FAIL' : 'PASS', `url=${page.url().replace(base({ app } as P), '') || '/'}; 링크 ${links}개; 첫 줄=${t.split('\n').slice(0, 6).join(' | ')}`)
    await page.screenshot({ path: SHOT('browser', `gap-06-root-${app}-${who ?? 'anon'}`) })
    await ctx.close()
  }
})

test('GAP-01/08: API가 끊기거나 500일 때 화면이 죽지 않음', async ({ browser }) => {
  for (const mode of ['abort', '500'] as const) {
    const bad: string[] = [], ok: string[] = []
    for (const p of PAGES.filter(x => x.who)) {
      const { ctx, page, bag } = await open(browser, p, { width: 390, height: 844 }, async pg => {
        await pg.route(/^http:\/\/localhost:\d+\/api\//, (r: any) => mode === 'abort' ? r.abort() : r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'INTERNAL', message: 'x' }) }))
      })
      const t = (await bodyText(page)).trim()
      const crashed = bag.pageErrors.length > 0 || t.length < 10 || /Unexpected Application Error|Cannot read|undefined/.test(t)
      ;(crashed ? bad : ok).push(`${p.id}${crashed ? '(' + (bag.pageErrors[0] || t.slice(0, 50)) + ')' : ''}`)
      if (p.id === 'status' || p.id === 'L record') await page.screenshot({ path: SHOT('browser', `gap-01-${mode}-${p.id.replace(/\W/g, '')}`) })
      await ctx.close()
    }
    rec(`GAP-01(API ${mode})`, bad.length === 0 ? 'PASS' : 'FAIL', `${mode}: 죽은 화면 ${bad.length}개 ${bad.join('; ')} / 유지 ${ok.length}개`)
  }
})

test('GAP-02: 기록 없는 계정의 빈 화면', async ({ browser }) => {
  reseed()
  const rows: string[] = []; let fail = false
  for (const path of ['/archive', '/status', '/moveout', '/compare/ENTRANCE', '/archive/add', '/share', '/settings']) {
    const { ctx, page, bag } = await open(browser, { id: path, app: 't', who: 'tenant-empty', path })
    const t = (await bodyText(page)).trim()
    const crash = bag.pageErrors.length > 0 || t.length < 10
    if (crash) fail = true
    rows.push(`${path} → ${page.url().replace(TENANT, '')} : ${t.split('\n').slice(0, 3).join(' | ').slice(0, 90)}`)
    await ctx.close()
  }
  rec('GAP-02(기록 없는 계정)', fail ? 'FAIL' : 'PASS', rows.join(' ;; '))
})

test('GAP-04/TC-47: 가로 넘침(375·320px)과 글자 200%', async ({ browser }) => {
  for (const w of [375, 320]) {
    const over: string[] = []
    for (const p of PAGES) {
      const { ctx, page } = await open(browser, p, { width: w, height: 760 })
      const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
      if (o.sw > o.iw + 1) over.push(`${p.id}(${o.sw}>${o.iw})`)
      await ctx.close()
    }
    rec(`GAP-04(가로 넘침 ${w}px)`, over.length === 0 ? 'PASS' : 'FAIL', over.length ? over.join('; ') : `${PAGES.length}개 화면 모두 가로 스크롤 없음`)
  }
  // 글자 200%: 기본 글자 크기를 2배로 키운 뒤 가로 넘침·내용 잘림 확인
  const over2: string[] = []
  for (const p of PAGES) {
    const { ctx, page } = await open(browser, p, { width: 390, height: 844 }, async pg => { await pg.addInitScript(() => { const s = document.createElement('style'); s.textContent = 'html{font-size:200% !important}'; document.addEventListener('DOMContentLoaded', () => document.head.appendChild(s)) }) })
    const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
    if (o.sw > o.iw + 1) over2.push(`${p.id}(${o.sw}>${o.iw})`)
    if (['record(draft)', 'status', 'L link'].includes(p.id)) await page.screenshot({ path: SHOT('browser', `tc-47-font200-${p.id.replace(/\W/g, '')}`) })
    await ctx.close()
  }
  rec('TC-47(글자 200% 가로 넘침)', over2.length === 0 ? 'PASS' : 'FAIL', over2.length ? over2.join('; ') : '기준 글자 크기를 2배로 키워도 가로 스크롤 없음(화면 18개). 글자가 잘리는지는 스크린샷 3장으로 눈 확인')
})

test('TC-47: 누르는 칸 44px, 대비 4.5:1(axe), 이름 없는 단추', async ({ browser }) => {
  const small: string[] = []; const axeFail: string[] = []; const names: string[] = []
  for (const p of PAGES) {
    const { ctx, page } = await open(browser, p)
    const bad = await page.evaluate(() => {
      const out: string[] = []
      document.querySelectorAll('a,button,input,select,textarea,[role=button],[role=checkbox],[role=switch]').forEach((e: any) => {
        const r = e.getBoundingClientRect(); const cs = getComputedStyle(e)
        if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') return
        if (e.type === 'hidden' || (e.type === 'file')) return
        if (r.width < 44 || r.height < 44) out.push(`${(e.getAttribute('aria-label') || e.innerText || e.placeholder || e.tagName).replace(/\n/g, ' ').slice(0, 14)}(${Math.round(r.width)}x${Math.round(r.height)})`)
      })
      return out
    })
    if (bad.length) small.push(`${p.id}: ${bad.slice(0, 6).join(', ')}${bad.length > 6 ? ` 외 ${bad.length - 6}` : ''}`)
    const res = await new AxeBuilder({ page }).withRules(['color-contrast', 'button-name', 'link-name', 'label', 'image-alt', 'html-has-lang', 'document-title', 'meta-viewport']).analyze()
    for (const v of res.violations) {
      const els = v.nodes.slice(0, 3).map(n => (n.target as string[]).join(' ').slice(0, 40)).join(' | ')
      if (v.id === 'color-contrast') axeFail.push(`${p.id}: 대비 ${v.nodes.length}곳(${els}; ${(v.nodes[0].any[0]?.message || '').slice(0, 90)})`)
      else names.push(`${p.id}: ${v.id} ${v.nodes.length}곳(${els})`)
    }
    await ctx.close()
  }
  rec('TC-47(누르는 칸 44px)', small.length === 0 ? 'PASS' : 'FAIL', small.length ? small.join(' ;; ') : '모든 화면의 누르는 요소가 44x44px 이상')
  rec('TC-47(대비 4.5:1, axe)', axeFail.length === 0 ? 'PASS' : 'FAIL', axeFail.length ? axeFail.join(' ;; ') : 'axe color-contrast 위반 0건')
  rec('TC-47(이름·라벨·문서 제목)', names.length === 0 ? 'PASS' : 'FAIL', names.length ? names.join(' ;; ') : 'axe 이름·라벨·lang·title 위반 0건')
})
