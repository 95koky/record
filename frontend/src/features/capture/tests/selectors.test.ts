import { describe, expect, it } from 'vitest'
import type { DraftPhoto, DraftSpaces } from '../draftTypes'
import { boardToDraftSpaces } from '../hydrate'
import {
  canConfirm,
  defectCount,
  spaceDefectCount,
  isFilled,
  missingRequired,
  nextRequiredSpace,
  requiredFilledCount,
  skippedOptionalSpaces,
  totalPhotoCount,
} from '../selectors'
import type { RecordSchemas } from '@/types/api'

function photo(partial: Partial<DraftPhoto> & Pick<DraftPhoto, 'photoNo' | 'spaceCode'>): DraftPhoto {
  return { shotType: 'WIDE', upload: 'uploaded', detailSaved: true, mismatchRetried: false, ...partial }
}

const filledRoom: DraftSpaces = {
  ENTRANCE: { status: 'NO_DEFECT', photos: [photo({ photoNo: 'a', spaceCode: 'ENTRANCE' })] },
  ROOM: {
    status: 'DEFECT',
    photos: [photo({ photoNo: 'b', spaceCode: 'ROOM' }), photo({ photoNo: 'c', spaceCode: 'ROOM', shotType: 'CLOSE' })],
  },
  KITCHEN: { status: 'NOT_APPLICABLE', photos: [] },
  BATHROOM: { status: 'NO_DEFECT', photos: [photo({ photoNo: 'd', spaceCode: 'BATHROOM' })] },
}

describe('isFilled', () => {
  it('상태를 고르기 전에는 사진이 있어도 채운 것이 아니다', () => {
    expect(isFilled({ status: null, photos: [photo({ photoNo: 'a', spaceCode: 'ROOM' })] })).toBe(false)
  })
  it('흠 있음은 전체 사진과 가까이 사진이 모두 있어야 채움', () => {
    expect(isFilled({ status: 'DEFECT', photos: [photo({ photoNo: 'a', spaceCode: 'ROOM' })] })).toBe(false)
    expect(
      isFilled({ status: 'DEFECT', photos: [photo({ photoNo: 'a', spaceCode: 'ROOM', shotType: 'CLOSE' })] }),
    ).toBe(false)
    expect(
      isFilled({
        status: 'DEFECT',
        photos: [
          photo({ photoNo: 'a', spaceCode: 'ROOM' }),
          photo({ photoNo: 'b', spaceCode: 'ROOM', shotType: 'CLOSE' }),
        ],
      }),
    ).toBe(true)
  })
  it('해당 없음은 사진 없이 채움', () => {
    expect(isFilled({ status: 'NOT_APPLICABLE', photos: [] })).toBe(true)
  })
  it('지문값이 맞지 않은 사진만 있으면 채움이 아니다', () => {
    expect(
      isFilled({ status: 'NO_DEFECT', photos: [photo({ photoNo: 'a', spaceCode: 'ROOM', upload: 'mismatch' })] }),
    ).toBe(false)
  })
})

describe('진행판 셈', () => {
  it('필수 4곳을 모두 채우면 4, 다음 찍을 곳은 없다', () => {
    expect(requiredFilledCount(filledRoom)).toBe(4)
    expect(nextRequiredSpace(filledRoom)).toBeUndefined()
    expect(missingRequired(filledRoom)).toEqual([])
  })
  it('아무것도 없으면 현관부터', () => {
    expect(nextRequiredSpace({})).toBe('ENTRANCE')
    expect(missingRequired({})).toHaveLength(4)
  })
  it('사진 수와 흠 수', () => {
    expect(totalPhotoCount(filledRoom)).toBe(4)
    expect(defectCount(filledRoom)).toBe(1)
  })
  it('SP2-01 흠 없음 공간에 가까이 사진이 남아 있어도 흠으로 세지 않는다', () => {
    const noDefectWithClose: DraftSpaces = {
      ENTRANCE: {
        status: 'NO_DEFECT',
        photos: [photo({ photoNo: 'a', spaceCode: 'ENTRANCE' }), photo({ photoNo: 'b', spaceCode: 'ENTRANCE', shotType: 'CLOSE' })],
      },
    }
    expect(defectCount(noDefectWithClose)).toBe(0)
    expect(spaceDefectCount(noDefectWithClose.ENTRANCE!)).toBe(0)
  })
  it('흠 있음 공간은 가까이 사진 수만큼, 지문값 불일치 사진은 뺀다', () => {
    const room: DraftSpaces = {
      ROOM: {
        status: 'DEFECT',
        photos: [
          photo({ photoNo: 'a', spaceCode: 'ROOM' }),
          photo({ photoNo: 'b', spaceCode: 'ROOM', shotType: 'CLOSE' }),
          photo({ photoNo: 'c', spaceCode: 'ROOM', shotType: 'CLOSE' }),
          photo({ photoNo: 'd', spaceCode: 'ROOM', shotType: 'CLOSE', upload: 'mismatch' }),
        ],
      },
    }
    expect(defectCount(room)).toBe(2)
  })
})

describe('canConfirm', () => {
  it('필수를 채워도 찍지 않은 선택 공간이 있으면 확인 체크가 있어야 한다', () => {
    expect(skippedOptionalSpaces(filledRoom)).toHaveLength(5)
    expect(canConfirm(filledRoom, false)).toBe(false)
    expect(canConfirm(filledRoom, true)).toBe(true)
  })
  it('아직 올라가지 않은 사진이 있으면 막는다', () => {
    const pending: DraftSpaces = {
      ...filledRoom,
      ENTRANCE: { status: 'NO_DEFECT', photos: [photo({ photoNo: 'a', spaceCode: 'ENTRANCE', upload: 'pending' })] },
    }
    expect(canConfirm(pending, true)).toBe(false)
  })
  it('필수가 비면 막는다', () => {
    expect(canConfirm({}, true)).toBe(false)
  })
})

describe('이어 하기(boardToDraftSpaces)', () => {
  const board: RecordSchemas['ProgressBoardResponse'] = {
    recordId: '3f2b8c1e-6a4d-4e2f-9b7a-1c2d3e4f5a6b',
    phase: 'MOVE_IN',
    requiredFilledCount: 1,
    requiredTotal: 4,
    missingRequired: ['ROOM', 'KITCHEN', 'BATHROOM'],
    canConfirm: false,
    spaces: [
      {
        spaceCode: 'ENTRANCE',
        required: true,
        status: 'DEFECT',
        filled: true,
        photoCount: 1,
        photos: [
          {
            photoNo: '8d1e2f3a-4b5c-4d6e-8f9a-0b1c2d3e4f5a',
            phase: 'MOVE_IN',
            shotType: 'CLOSE',
            receivedAt: '2026-12-08T14:02:15+09:00',
            hashMatch: 'MATCH',
            lateUpload: false,
            label: 'MOLD',
            text: '천장 모서리',
            thumbnail: { url: 'https://photos.invalid/t.jpg', expiresAt: '2026-12-08T14:12:15+09:00' },
          },
          {
            photoNo: '9d1e2f3a-4b5c-4d6e-8f9a-0b1c2d3e4f5a',
            phase: 'MOVE_OUT',
            shotType: 'CLOSE',
            receivedAt: '2026-12-08T14:02:15+09:00',
            hashMatch: 'MATCH',
            lateUpload: false,
            thumbnail: { url: 'https://photos.invalid/u.jpg', expiresAt: '2026-12-08T14:12:15+09:00' },
          },
        ],
      },
    ],
  }
  it('서버 사진은 올라간 사진으로 깔고 입주 때 사진만 가져온다', () => {
    const spaces = boardToDraftSpaces(board)
    expect(spaces.ENTRANCE?.status).toBe('DEFECT')
    expect(spaces.ENTRANCE?.photos).toHaveLength(1)
    expect(spaces.ENTRANCE?.photos[0]).toMatchObject({ upload: 'uploaded', label: 'MOLD', text: '천장 모서리' })
  })
})
