import { describe, expect, it } from 'vitest'
import { formatMonthDay, formatMonthDayTime, formatYmd, todayKst, earliestMoveInKst } from '../format'

describe('날짜 표시', () => {
  it('한국 시간으로 보여 준다', () => {
    expect(formatMonthDay('2026-12-15T00:00:00+09:00')).toBe('12월 15일')
    expect(formatMonthDayTime('2026-12-08T15:10:00+09:00')).toBe('12월 8일 오후 3:10')
    expect(formatMonthDayTime('2026-12-08T09:05:00+09:00')).toBe('12월 8일 오전 9:05')
  })
  it('날짜만 있는 값은 그대로', () => {
    expect(formatYmd('2026-12-08')).toBe('2026년 12월 8일')
  })
  it('오늘(한국 시간)은 UTC 로 전날이어도 한국 날짜', () => {
    expect(todayKst(new Date('2026-12-07T16:30:00Z'))).toBe('2026-12-08')
  })
  it('입주일은 오늘의 2년 전 같은 날부터 고른다(2월 29일이면 2월 28일)', () => {
    expect(earliestMoveInKst('2026-12-14')).toBe('2024-12-14')
    expect(earliestMoveInKst('2028-02-29')).toBe('2026-02-28')
    expect(earliestMoveInKst('2026-01-31')).toBe('2024-01-31')
  })
})
