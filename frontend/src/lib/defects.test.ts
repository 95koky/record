import { describe, expect, it } from 'vitest'
import { flawCountOf, flawPhotos, totalFlawCount } from './defects'

const wide = { shotType: 'WIDE' }
const close = { shotType: 'CLOSE' }

describe('흠 건수 기준: 흠 있음으로 표시한 공간의 가까이 사진 수', () => {
  it('흠 있음 공간은 가까이 사진만 센다', () => {
    expect(flawCountOf({ status: 'DEFECT', photos: [wide, close, close] })).toBe(2)
  })
  it('흠 없음·해당 없음·아직 안 고른 공간은 가까이 사진이 있어도 0', () => {
    expect(flawCountOf({ status: 'NO_DEFECT', photos: [wide, close] })).toBe(0)
    expect(flawCountOf({ status: 'NOT_APPLICABLE', photos: [close] })).toBe(0)
    expect(flawCountOf({ status: null, photos: [close] })).toBe(0)
    expect(flawCountOf({ photos: [close] })).toBe(0)
  })
  it('흠 있음인데 가까이 사진이 아직 없으면 1건(서버와 같은 규칙)이고 사진 목록은 비어 있다', () => {
    expect(flawCountOf({ status: 'DEFECT', photos: [wide] })).toBe(1)
    expect(flawPhotos({ status: 'DEFECT', photos: [wide] })).toEqual([])
  })
  it('빈 값은 0', () => {
    expect(flawCountOf(undefined)).toBe(0)
    expect(flawCountOf(null)).toBe(0)
  })
  it('여러 공간 합계는 공간별 건수를 더한 것과 같다', () => {
    const spaces = [
      { status: 'DEFECT', photos: [wide, close, close] },
      { status: 'NO_DEFECT', photos: [wide, close] },
      { status: 'DEFECT', photos: [wide, close] },
      { status: 'DEFECT', photos: [wide] },
      undefined,
    ]
    expect(totalFlawCount(spaces)).toBe(4)
  })
})
