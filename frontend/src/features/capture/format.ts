const KST = 'Asia/Seoul'

function parts(date: Date, options: Intl.DateTimeFormatOptions): Record<string, string> {
  const result: Record<string, string> = {}
  for (const part of new Intl.DateTimeFormat('ko-KR', { timeZone: KST, ...options }).formatToParts(date)) {
    result[part.type] = part.value
  }
  return result
}

/** "12월 15일" (한국 시간 기준) */
export function formatMonthDay(value: string | Date): string {
  const p = parts(new Date(value), { month: 'numeric', day: 'numeric' })
  return `${p.month}월 ${p.day}일`
}

/** "12월 9일 오후 3:42" */
export function formatMonthDayTime(value: string | Date): string {
  const p = parts(new Date(value), { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
  return `${p.month}월 ${p.day}일 ${p.dayPeriod} ${p.hour}:${p.minute}`
}

/** "2026년 12월 9일" — 날짜만 있는 값(YYYY-MM-DD)을 시간대 영향 없이 쓴다 */
export function formatYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return `${y}년 ${m}월 ${d}일`
}

/** 서비스 기준 오늘(한국 시간) YYYY-MM-DD. 입주일은 오늘보다 뒤일 수 없다 */
export function todayKst(now: Date = new Date()): string {
  const p = parts(now, { year: 'numeric', month: '2-digit', day: '2-digit' })
  return `${p.year}-${p.month}-${p.day}`
}
