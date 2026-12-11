import type { RecordSchemas } from '@/types/api'

export type SpaceCode = RecordSchemas['SpaceCode']
export type DefectLabel = RecordSchemas['DefectLabel']

/** 화면에 쓰는 공간 안내 글. 프로토타입 app.js 의 SPACES 와 같은 글 */
export interface SpaceInfo {
  code: SpaceCode
  name: string
  /** 줄여 부르는 이름 */
  short: string
  parts: string
  tip: string
  required: boolean
}

export const REQUIRED_SPACES: SpaceCode[] = ['ENTRANCE', 'ROOM', 'KITCHEN', 'BATHROOM']
export const OPTIONAL_SPACES: SpaceCode[] = ['WINDOW', 'OTHER_ROOM', 'BALCONY', 'CLOSET', 'APPLIANCE']
export const ALL_SPACES: SpaceCode[] = [...REQUIRED_SPACES, ...OPTIONAL_SPACES]

export const SPACE_INFO: Record<SpaceCode, SpaceInfo> = {
  ENTRANCE: { code: 'ENTRANCE', name: '현관', short: '현관', parts: '문·도어락·신발장·바닥', tip: '문 앞에서 현관 전체가 보이게', required: true },
  ROOM: { code: 'ROOM', name: '방(거실 포함)', short: '방', parts: '벽지·바닥·천장·콘센트', tip: '방 입구에서 바닥까지 보이게', required: true },
  KITCHEN: { code: 'KITCHEN', name: '주방', short: '주방', parts: '싱크대·배수구·가스레인지·후드', tip: '싱크대와 조리대가 보이게', required: true },
  BATHROOM: { code: 'BATHROOM', name: '욕실', short: '욕실', parts: '세면대·변기·배수구·실리콘·환풍기·타일', tip: '문 앞에서 욕실 전체가 보이게', required: true },
  WINDOW: { code: 'WINDOW', name: '창문', short: '창문', parts: '창틀·방충망·실리콘·곰팡이', tip: '창 전체가 보이게', required: false },
  OTHER_ROOM: { code: 'OTHER_ROOM', name: '다른 방', short: '다른 방', parts: '벽지·바닥·천장·콘센트', tip: '방 입구에서 바닥까지 보이게', required: false },
  BALCONY: { code: 'BALCONY', name: '베란다', short: '베란다', parts: '바닥·배수구·창틀·벽', tip: '베란다 전체가 보이게', required: false },
  CLOSET: { code: 'CLOSET', name: '붙박이장·옷장', short: '붙박이장', parts: '문짝·선반·안쪽 벽', tip: '문을 열고 안쪽까지 보이게', required: false },
  APPLIANCE: { code: 'APPLIANCE', name: '집에 딸린 물건', short: '딸린 물건', parts: '에어컨·냉장고·세탁기 같은 옵션', tip: '물건 전체가 보이게', required: false },
}

export function isSpaceCode(value: string | undefined): value is SpaceCode {
  return !!value && value in SPACE_INFO
}

/** 해당 없음을 고를 수 있는 공간: 선택 공간과 주방("주방 없음") */
export function canBeNotApplicable(code: SpaceCode): boolean {
  return !SPACE_INFO[code].required || code === 'KITCHEN'
}

/** 흠 이름표 6개(계약의 DefectLabel, dev-plan A-01) */
export const DEFECT_LABELS: Array<{ value: DefectLabel; text: string }> = [
  { value: 'STAIN', text: '얼룩' },
  { value: 'SCRATCH', text: '긁힘' },
  { value: 'MOLD', text: '곰팡이' },
  { value: 'NOT_WORKING', text: '작동 안 됨' },
  { value: 'SMELL', text: '냄새' },
  { value: 'OTHER', text: '기타' },
]

export function defectLabelText(label: DefectLabel | null | undefined): string | undefined {
  return DEFECT_LABELS.find((item) => item.value === label)?.text
}

/** 먼저 볼 곳 6가지(프로토타입 LOOK). group 은 어느 공간 안내인지 */
export const LOOK_ITEMS: Array<{ title: string; group: string; spaces: SpaceCode[]; hint: string }> = [
  { title: '벽지 얼룩·찍힘', group: '방', spaces: ['ROOM', 'OTHER_ROOM'], hint: '가구 놓을 자리, 콘센트 주변' },
  { title: '바닥 긁힘·들뜸', group: '방', spaces: ['ROOM', 'OTHER_ROOM'], hint: '방 가운데와 문 앞' },
  { title: '실리콘 곰팡이', group: '욕실', spaces: ['BATHROOM'], hint: '세면대·욕조 둘레, 천장 모서리' },
  { title: '배수구 물 빠짐', group: '욕실', spaces: ['BATHROOM'], hint: '세면대·바닥 배수구에 물 부어 보기' },
  { title: '도어락·문 손잡이', group: '현관', spaces: ['ENTRANCE'], hint: '열고 닫아 보며 작동 확인' },
  { title: '창틀 곰팡이·결로', group: '창문(선택)', spaces: ['WINDOW'], hint: '창틀 아래쪽과 방충망' },
]
