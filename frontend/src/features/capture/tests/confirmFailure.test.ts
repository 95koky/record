import { describe, expect, it } from 'vitest'
import { lastAdditionDay, spacesToReupload } from '../confirmFailure'
import { formatMonthDay } from '../format'

describe('confirmFailure', () => {
  it('다시 올릴 공간만 뽑는다', () => {
    expect(
      spacesToReupload({
        status: 422,
        code: 'CONFIRM_REQUIREMENTS_UNMET',
        message: '',
        details: { spacesToReupload: ['BATHROOM', 'NOPE', 3] },
      }),
    ).toEqual(['BATHROOM'])
  })
  it('다른 오류나 details 가 없으면 빈 목록', () => {
    expect(spacesToReupload({ status: 409, code: 'RECORD_LOCKED', message: '' })).toEqual([])
    expect(spacesToReupload({ status: 422, code: 'CONFIRM_REQUIREMENTS_UNMET', message: '' })).toEqual([])
  })
  it('마감이 8일째 0시면 마지막 날은 그 전날', () => {
    expect(formatMonthDay(lastAdditionDay('2026-12-16T00:00:00+09:00'))).toBe('12월 15일')
  })
})
