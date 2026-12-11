const TIME_ZONE = 'Asia/Seoul'

function parts(iso: string, options: Intl.DateTimeFormatOptions): Record<string, string> {
  const formatter = new Intl.DateTimeFormat('ko-KR', { timeZone: TIME_ZONE, ...options })
  return Object.fromEntries(formatter.formatToParts(new Date(iso)).map((part) => [part.type, part.value]))
}

/** "12월 9일" (한국 시간) */
export function formatDay(iso: string): string {
  const p = parts(iso, { month: 'numeric', day: 'numeric' })
  return `${p.month}월 ${p.day}일`
}

/** "12월 9일 오후 7:12" (한국 시간) */
export function formatDateTime(iso: string): string {
  const p = parts(iso, { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
  const meridiem = p.dayPeriod === 'AM' || p.dayPeriod === '오전' ? '오전' : '오후'
  return `${p.month}월 ${p.day}일 ${meridiem} ${p.hour}:${p.minute}`
}

/** "오후 7:12" */
export function formatTime(iso: string): string {
  const p = parts(iso, { hour: 'numeric', minute: '2-digit', hour12: true })
  const meridiem = p.dayPeriod === 'AM' || p.dayPeriod === '오전' ? '오전' : '오후'
  return `${meridiem} ${p.hour}:${p.minute}`
}

/** "2026-12-09" 같은 날짜 값을 "2026년 12월 9일"로 */
export function formatDateValue(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return date
  return `${year}년 ${month}월 ${day}일`
}

/** "2026-12-09" 같은 날짜 값을 "12월 9일"로 */
export function formatMonthDay(date: string): string {
  const [, month, day] = date.split('-').map(Number)
  if (!month || !day) return date
  return `${month}월 ${day}일`
}

/** 입주일(날짜 값)을 1일째로 세어, 어떤 시각이 입주 며칠째인지 돌려준다(한국 날짜 기준) */
export function moveInDayNumber(moveInDate: string, iso: string): number {
  const [year, month, day] = moveInDate.slice(0, 10).split('-').map(Number)
  const base = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)
  const kst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000)
  const target = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate())
  return Math.max(1, Math.floor((target - base) / 86_400_000) + 1)
}

/** "26.12.9" 처럼 줄인 날짜(비교 화면 사진 밑 글자) */
export function formatShortDate(iso: string): string {
  const p = parts(iso, { year: '2-digit', month: 'numeric', day: 'numeric' })
  return `${p.year}.${p.month}.${p.day}`
}
