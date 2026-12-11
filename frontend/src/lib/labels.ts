import type { RecordSchemas } from '@/types/api'

type SpaceCode = RecordSchemas['SpaceCode']
type DefectLabel = RecordSchemas['DefectLabel']

/** 화면에 쓰는 공간 이름(프로토타입 SPACES 와 같은 글자) */
export const SPACE_NAMES: Record<SpaceCode, string> = {
  ENTRANCE: '현관',
  ROOM: '방(거실 포함)',
  KITCHEN: '주방',
  BATHROOM: '욕실',
  WINDOW: '창문',
  OTHER_ROOM: '다른 방',
  BALCONY: '발코니',
  CLOSET: '붙박이장',
  APPLIANCE: '가전',
}

/** 짧은 이름(탭·한 줄 목록). 방은 "방"으로 줄임 */
export const SPACE_SHORT_NAMES: Record<SpaceCode, string> = { ...SPACE_NAMES, ROOM: '방' }

/** 꼭 채워야 하는 공간 4곳(dev-plan A-07) */
export const REQUIRED_SPACES: SpaceCode[] = ['ENTRANCE', 'ROOM', 'KITCHEN', 'BATHROOM']

/** 흠 이름표. 프로토타입의 "물 샘·안 빠짐"은 계약에 없어 기타 + 글로 남긴다(dev-plan A-01) */
export const DEFECT_LABEL_NAMES: Record<DefectLabel, string> = {
  STAIN: '얼룩',
  SCRATCH: '긁힘',
  MOLD: '곰팡이',
  NOT_WORKING: '작동 안 됨',
  SMELL: '냄새',
  OTHER: '기타',
}

export function spaceName(code: SpaceCode): string {
  return SPACE_NAMES[code]
}

export function spaceShortName(code: SpaceCode): string {
  return SPACE_SHORT_NAMES[code]
}

export function defectLabelName(label: DefectLabel | null | undefined): string {
  return label ? DEFECT_LABEL_NAMES[label] : '흠 사진'
}

/** 공간 코드를 화면 순서로 줄 세운다(꼭 채울 4곳이 앞, 나머지는 원래 순서) */
export function sortSpaces<T extends { spaceCode: SpaceCode }>(items: T[]): T[] {
  const rank = (code: SpaceCode) => {
    const index = REQUIRED_SPACES.indexOf(code)
    return index === -1 ? REQUIRED_SPACES.length : index
  }
  return [...items].sort((a, b) => rank(a.spaceCode) - rank(b.spaceCode))
}
