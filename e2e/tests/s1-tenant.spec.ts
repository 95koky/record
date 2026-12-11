import { test, expect } from '@playwright/test'
import { loginTenant, TENANT, SHOT, spa, bodyText, collect, rec, reseed, blockExternal, API, bearer, MEMBER } from './helpers'

const phone = { viewport: { width: 390, height: 844 } }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }


test('TC-01/02: 시작 화면 동의 3칸과 카카오 시작(웹에서 가능한 범위)', async ({ browser }) => {
  const ctx = await browser.newContext(phone); const page = await ctx.newPage(); const bag = collect(page); const ext = await blockExternal(page)
  await page.goto(TENANT + '/welcome'); await page.waitForTimeout(1500)
  const btn = page.getByRole('button', { name: /카카오로 시작하기/ })
  const disabledBefore = await btn.isDisabled()
  const boxes = page.getByRole('checkbox'); const n = await boxes.count()
  for (let i = 0; i < n; i++) await boxes.nth(i).check()
  const enabledAfter = await btn.isEnabled()
  rec('TC-02(UI)', disabledBefore && enabledAfter && n === 3 ? 'PASS' : 'FAIL', `동의 칸 ${n}개, 동의 전 비활성=${disabledBefore}, 모두 체크 뒤 활성=${enabledAfter}`)
  await page.screenshot({ path: SHOT('browser', 'tc-02-welcome') })
  await btn.click(); await page.waitForTimeout(2500)
  const url = page.url(); const txt = (await bodyText(page)).slice(0, 200).replace(/\n/g, ' | ')
  rec('TC-01', 'UNVERIFIED', `카카오 크리덴셜 없음. 시작 버튼을 누르면 url=${url.replace(TENANT, '')}, 바깥 요청 시도=${JSON.stringify(ext)}, 화면=${txt}, 오류=${JSON.stringify([...bag.http, ...bag.pageErrors])}`)
  await page.screenshot({ path: SHOT('browser', 'tc-01-after-kakao-click') })
  await ctx.close()
})

test('TC-05/TC-43(401): 만료·무효 토큰이면 시작 화면으로', async ({ browser }) => {
  const ctx = await browser.newContext(phone)
  await ctx.addInitScript(() => localStorage.setItem('CapacitorStorage.bangjeung.session', JSON.stringify({ token: 'not-a-token', expiresAt: Date.now() + 1e7, memberId: '00000000-0000-4000-8000-000000000101' })))
  const page = await ctx.newPage(); await page.goto(TENANT + '/record'); await page.waitForTimeout(3000)
  rec('TC-43(401)', page.url().includes('/welcome') ? 'PASS' : 'FAIL', `무효 토큰으로 /record 열기 → ${page.url().replace(TENANT, '')}`)
  await ctx.close()
})

test('TC-04/14/15: 집 정보 입력 → 안내 → 진행판 → 새로고침 이어 하기', async ({ browser }) => {
  const ctx = await browser.newContext(phone); await loginTenant(ctx, 'tenant-empty')
  const page = await ctx.newPage(); const bag = collect(page)
  await page.goto(TENANT + '/record'); await page.waitForTimeout(2000)
  const emptyMsg = await bodyText(page)
  rec('GAP-02(기록 없음 진행판)', /아직 시작한 입주 기록이 없어요/.test(emptyMsg) ? 'PASS' : 'FAIL', `기록 없는 계정의 /record: ${emptyMsg.slice(0, 80).replace(/\n/g, ' | ')}`)
  await page.goto(TENANT + '/house'); await page.waitForTimeout(1200)
  await page.getByPlaceholder('예: 도로명 주소를 적어 주세요').fill('서울특별시 가상구 검증로 9')
  await page.locator('input[type=date]').first().fill(today())
  const submit = page.getByRole('button', { name: '기록 시작' })
  await page.waitForTimeout(300)
  await submit.click(); await page.waitForTimeout(2000)
  const afterBlank = await bodyText(page)
  const blankUrl = page.url().replace(TENANT, '')
  rec('TC-04(동·호수 비움)', blankUrl.startsWith('/guide') ? 'PASS' : (/동|호수|입력|적어/.test(afterBlank) && blankUrl.startsWith('/house') ? 'NOTE' : 'FAIL'),
    `동·호수 비우고 제출 → url=${blankUrl}. 안내=${afterBlank.split('\n').filter(l => /동|호수|적어|입력/.test(l)).slice(0, 3).join(' / ')}`)
  await page.screenshot({ path: SHOT('browser', 'tc-04-house-blank') })
  if (blankUrl.startsWith('/house')) {
    await page.getByPlaceholder('예: 101동 502호').fill('없음'); await submit.click(); await page.waitForTimeout(2500)
  }
  rec('TC-04', page.url().includes('/guide') ? 'PASS' : 'FAIL', `집 정보 저장 뒤 이동: ${page.url().replace(TENANT, '')}, 오류=${JSON.stringify(bag.http)}`)
  await page.getByRole('button', { name: /찍으러 가기/ }).click(); await page.waitForTimeout(2500)
  const board = await bodyText(page)
  rec('TC-14(새 기록 진행판)', /필수 4곳 중 0곳/.test(board) ? 'PASS' : 'FAIL', `진행판: ${board.slice(0, 120).replace(/\n/g, ' | ')}`)
  await page.screenshot({ path: SHOT('coverage', 'SCR-home-dev-final') })
  fs_write('home-empty', board)
  await page.reload(); await page.waitForTimeout(3000)
  const again = await bodyText(page)
  rec('TC-15(새로고침 이어 하기)', /필수 4곳 중 0곳/.test(again) ? 'PASS' : 'FAIL', `새로고침 뒤: ${again.slice(0, 120).replace(/\n/g, ' | ')}`)
  rec('P-08잔여(초안 복원 뒤 머리 영역)', /검증로 9/.test(again) ? 'PASS' : 'FAIL', `새로고침 뒤 진행판 제목에 집 주소가 있는지: ${/검증로 9/.test(again) ? '있음' : '없음(내 집으로 표시, 입주일 칩 없음=' + !/입주 \d+월/.test(again) + ')'}`)
  await page.screenshot({ path: SHOT('browser', 'tc-15-after-reload') })
  await ctx.close()
})

test('TC-06/07/12: 주방 없음 처리, 사진 찍기(가짜 카메라)와 올리기 실패 표시', async ({ browser }) => {
  const ctx = await browser.newContext(phone); await loginTenant(ctx, 'tenant-empty')
  const page = await ctx.newPage(); const bag = collect(page)
  await page.goto(TENANT + '/record'); await page.waitForTimeout(2500)
  await page.getByText('주방').first().click(); await page.waitForTimeout(1500)
  const kitchenChip = await page.getByRole('button', { name: '주방 없음' }).count()
  await page.getByRole('button', { name: '주방 없음' }).click(); await page.waitForTimeout(1500)
  await page.waitForTimeout(800)
  const t = await bodyText(page)
  rec('TC-06(주방 없음)', kitchenChip === 1 && /필수 4곳 중 1곳/.test(t) && /주방 없음/.test(t) ? 'PASS' : 'FAIL', `주방 없음 뒤 진행판: ${t.slice(0, 130).replace(/\n/g, ' | ')}`)
  await page.screenshot({ path: SHOT('coverage', 'SCR-homenone-dev-final') })
  // 현관 사진 찍기
  await page.getByText('현관').first().click(); await page.waitForTimeout(2500)
  await page.screenshot({ path: SHOT('browser', 'tc-07-camera-before') })
  const reqs: string[] = []
  page.on('request', r => { if (r.url().includes('/photos')) reqs.push(`${r.method()} ${new URL(r.url()).pathname.replace(/[0-9a-f-]{36}/g, '{id}')}`) })
  const resp: string[] = []
  page.on('response', r => { if (r.url().includes('/photos')) resp.push(`${r.status()}`) })
  const nonKitchenNoneChip = await page.getByRole('button', { name: '주방 없음' }).count()
  rec('TC-06(현관엔 없음 단추 없음)', nonKitchenNoneChip === 0 ? 'PASS' : 'FAIL', `현관 촬영 화면의 "주방 없음" 단추 수=${nonKitchenNoneChip}`)
  await page.getByRole('button', { name: '찍기', exact: true }).click()
  await page.waitForTimeout(6000)
  const t2 = await bodyText(page)
  await page.screenshot({ path: SHOT('browser', 'tc-07-after-shot') })
  rec('TC-07(올리기)', 'UNVERIFIED', `S3 없음. 찍은 뒤 요청=${JSON.stringify(reqs)}, 응답=${JSON.stringify(resp)}, 화면=${t2.slice(0, 160).replace(/\n/g, ' | ')}`)
  rec('GAP-01(올리기 실패 화면)', /크래시|undefined|NaN/.test(t2) || bag.pageErrors.length ? 'FAIL' : 'PASS', `올리기 실패 상태에서 화면 유지·오류 없음. 페이지 오류=${JSON.stringify(bag.pageErrors)}, 표시=${t2.split('\n').filter(l => /올라|올리|다시|실패|못/.test(l)).slice(0, 4).join(' / ')}`)
  await ctx.close()
})

function fs_write(name: string, text: string) { require('node:fs').writeFileSync(SHOT('coverage', 'final-' + name).replace('.png', '.txt'), text) }
