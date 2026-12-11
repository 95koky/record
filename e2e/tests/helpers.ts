import { execFileSync } from 'node:child_process'
import path from 'node:path'
import type { BrowserContext, Page } from '@playwright/test'

export const ROOT = path.resolve(__dirname, '../..')
export const TENANT = 'http://localhost:3000'
export const LANDLORD = 'http://localhost:3001'
export const ID = (n: string) => `00000000-0000-4000-8000-${n.padStart(12, '0')}`
export const MEMBER: Record<string, string> = {
  'tenant-draft': ID('101'), 'tenant-confirmed': ID('102'), 'tenant-moveout': ID('103'), 'tenant-other': ID('104'),
  'tenant-empty': ID('105'), 'tenant-boundary': ID('106'), 'landlord-a': ID('107'), 'landlord-b': ID('108'),
  'tenant-moving-out': ID('109'),
}
// 시드 링크 값(local 시험 전용 가짜 값, test-data.md 2장)
export const LINK = (n: string) => `seed-link-${n.padStart(4, '0')}-`.padEnd(40, 'a')

function token(alias: string): string {
  return execFileSync('python3', [path.join(ROOT, 'test-data/make_token.py'), '--ttl', '7200', alias], { cwd: ROOT }).toString().trim()
}

/** 임차인: localStorage 에 시험 토큰을 심는다(앱의 Preferences 웹 저장 위치와 같음) */
export async function loginTenant(context: BrowserContext, alias: string) {
  await blockS3(context)
  const value = JSON.stringify({ token: token(alias), expiresAt: Date.now() + 7000_000, memberId: MEMBER[alias] })
  await context.addInitScript(([k, v]) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }, ['CapacitorStorage.bangjeung.session', value])
}

/** 임대인: bj_session 쿠키 */
export async function loginLandlord(context: BrowserContext, alias: string) {
  await blockS3(context)
  await context.addCookies([{ name: 'bj_session', value: token(alias), domain: 'localhost', path: '/', httpOnly: false, secure: false, sameSite: 'Lax' }])
}

export const SHOT = (dir: string, name: string) => path.join(ROOT, '.temp', dir, `${name}.png`)

/** 콘솔 오류·실패 응답 수집 */
export function collect(page: Page) {
  const bag = { consoleErrors: [] as string[], http: [] as string[], pageErrors: [] as string[] }
  page.on('console', m => { if (m.type() === 'error') bag.consoleErrors.push(m.text().slice(0, 200)) })
  page.on('pageerror', e => bag.pageErrors.push(String(e).slice(0, 200)))
  page.on('response', r => { if (r.status() >= 400 && r.url().includes('/api/')) bag.http.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname.replace(/seed-link-[a-z0-9-]+/, '{link}')}`) })
  return bag
}

/** 새로고침 없이 앱 안에서 주소만 바꿔 이동(메모리 상태 유지). 앱 안 화면 이동과 같은 효과 */
export async function spa(page: Page, to: string) {
  await page.evaluate((u) => { window.history.pushState({}, '', u); window.dispatchEvent(new PopStateEvent('popstate')) }, to)
  await page.waitForTimeout(1500)
}
export async function bodyText(page: Page) { return (await page.locator('body').innerText()) }

import fs from 'node:fs'
import { expect } from '@playwright/test'

export type Status = 'PASS' | 'FAIL' | 'UNVERIFIED' | 'NOTE'
const NOTES = path.join(ROOT, '.temp/browser/notes.jsonl')
/** 시험 결과 한 줄 기록. FAIL 이면 Playwright 도 실패로 센다(soft). 최종 표는 notes.jsonl 에서 만든다 */
export function rec(id: string, status: Status, detail: string) {
  fs.mkdirSync(path.dirname(NOTES), { recursive: true })
  fs.appendFileSync(NOTES, JSON.stringify({ id, status, detail, at: new Date().toISOString() }) + '\n')
  if (status === 'FAIL') expect.soft(false, `${id}: ${detail}`).toBe(true)
}
export function reseed() { execFileSync('python3', [path.join(ROOT, 'test-data/load.py')], { cwd: ROOT, stdio: 'ignore' }) }
export function psql(sql: string): string {
  return execFileSync('bash', [path.join(ROOT, '.temp/qa-psql.sh'), sql], { cwd: ROOT }).toString()
}
export const API = 'http://localhost:8000'
export function bearer(alias: string) { return { Authorization: `Bearer ${token(alias)}` } }
/** 외부 도메인 요청은 막고 시도한 주소만 모은다(카카오 등으로 실제 나가지 않게) */
export async function blockExternal(page: Page) {
  const hits: string[] = []
  await page.route(/^https?:\/\/(?!localhost)/, route => { hits.push(route.request().url().replace(/(client_id|state|redirect_uri)=[^&]*/g, '$1=…').slice(0, 160)); route.abort() })
  return hits
}

/** 가짜 버킷 주소(S3)로 브라우저가 나가지 않게 막는다. 사진 칸은 "불러오지 못했어요"로 보이는 것이 정상 */
export async function blockS3(context: BrowserContext) {
  await context.route(/\.s3\.amazonaws\.com/, route => route.abort())
}
