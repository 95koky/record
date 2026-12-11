import { OPTIONAL_SPACES, REQUIRED_SPACES, type SpaceCode } from './spaces'
import { flawCountOf } from '@/lib/defects'
import type { DraftPhoto, DraftSpace, DraftSpaces } from './draftTypes'

export const EMPTY_SPACE: DraftSpace = { status: null, photos: [] }

export const spaceOf = (spaces: DraftSpaces, code: SpaceCode): DraftSpace => spaces[code] ?? EMPTY_SPACE

/** 채운 사진으로 세는 것: 지문값 불일치 사진은 뺀다(서버 셈법과 같음) */
export const countedPhotos = (space: DraftSpace): DraftPhoto[] => space.photos.filter((p) => p.upload !== 'mismatch')

/**
 * 한 공간이 채워졌는지.
 * 해당 없음은 사진 없이 채움, 흠 없음은 전체 사진 1장 이상, 흠 있음은 가까이 사진 1장 이상.
 */
export function isFilled(space: DraftSpace): boolean {
  if (space.status === 'NOT_APPLICABLE') return true
  const photos = countedPhotos(space)
  if (space.status === 'NO_DEFECT') return photos.length > 0
  if (space.status === 'DEFECT') {
    return photos.some((p) => p.shotType === 'WIDE') && photos.some((p) => p.shotType === 'CLOSE')
  }
  return false
}

export const requiredFilledCount = (spaces: DraftSpaces): number =>
  REQUIRED_SPACES.filter((code) => isFilled(spaceOf(spaces, code))).length

export const nextRequiredSpace = (spaces: DraftSpaces): SpaceCode | undefined =>
  REQUIRED_SPACES.find((code) => !isFilled(spaceOf(spaces, code)))

export const missingRequired = (spaces: DraftSpaces): SpaceCode[] =>
  REQUIRED_SPACES.filter((code) => !isFilled(spaceOf(spaces, code)))

export const totalPhotoCount = (spaces: DraftSpaces): number =>
  Object.values(spaces).reduce((sum, space) => sum + (space ? countedPhotos(space).length : 0), 0)

/** 한 공간의 흠 건수: 흠 있음으로 표시한 공간의 가까이 사진 수(지문값 불일치 사진은 뺌). 기준은 lib/defects.ts */
export const spaceDefectCount = (space: DraftSpace): number => flawCountOf({ status: space.status, photos: countedPhotos(space) })

/** 흠 수: 모든 공간의 흠 건수 합계 */
export const defectCount = (spaces: DraftSpaces): number =>
  Object.values(spaces).reduce((sum, space) => sum + (space ? spaceDefectCount(space) : 0), 0)

/** 아직 서버에 올라가지 않았거나 대조에 실패한 사진이 하나라도 있는지(확정 전에 막는다) */
export const hasUnsettledPhotos = (spaces: DraftSpaces): boolean =>
  Object.values(spaces).some((space) => space?.photos.some((p) => p.upload !== 'uploaded'))

/** 확정 버튼을 열어도 되는지: 필수 4곳 채움 + 모든 사진이 올라감 + 해당 없음이 아닌 빈 선택 공간 확인 */
export function canConfirm(spaces: DraftSpaces, skippedChecked: boolean): boolean {
  if (missingRequired(spaces).length > 0) return false
  if (hasUnsettledPhotos(spaces)) return false
  return skippedOptionalSpaces(spaces).length === 0 || skippedChecked
}

/** 찍지 않은 선택 공간(채우지 않은 것) */
export const skippedOptionalSpaces = (spaces: DraftSpaces): SpaceCode[] =>
  OPTIONAL_SPACES.filter((code) => !isFilled(spaceOf(spaces, code)))

export const notApplicableSpaces = (spaces: DraftSpaces): SpaceCode[] =>
  (Object.keys(spaces) as SpaceCode[]).filter((code) => spaces[code]?.status === 'NOT_APPLICABLE')
