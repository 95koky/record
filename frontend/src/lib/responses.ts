import type { DeliverySchemas } from '@/types/api'
import { REQUIRED_SPACES } from './labels'

type Line = DeliverySchemas['LandlordResponseLine']
type SpaceCode = DeliverySchemas['SpaceCode']
type SpaceView = DeliverySchemas['LandlordSpaceView']

/** 이 공간에 해당하는 응답 줄(전체 응답 + 이 공간 항목 응답, 처음 기록 쪽). 오래된 것부터 */
function linesForSpace(lines: Line[], code: SpaceCode): Line[] {
  return lines
    .filter(
      (line) =>
        line.target.scope === 'ALL' ||
        (line.target.scope === 'ITEM' && line.target.section !== 'ADDITION' && line.target.spaceCode === code),
    )
    .sort((a, b) => a.respondedAt.localeCompare(b.respondedAt))
}

/** 공간의 지금 응답(가장 나중 줄). 응답이 없으면 undefined */
export function currentResponse(lines: Line[], code: SpaceCode): Line | undefined {
  const list = linesForSpace(lines, code)
  return list[list.length - 1]
}

/** 공간의 이전 응답들(바꾸기 전 줄). 가장 최근 것부터 */
export function previousResponses(lines: Line[], code: SpaceCode): Line[] {
  const list = linesForSpace(lines, code)
  return list.slice(0, -1).reverse()
}

/** 응답이 필요한 공간: 꼭 채울 4곳 중 "해당 없음(주방 없음)"이 아닌 곳. 기록에 없는 공간은 뺀다 */
export function respondableSpaces(firstRecord: SpaceView[]): SpaceView[] {
  return REQUIRED_SPACES.map((code) => firstRecord.find((space) => space.spaceCode === code)).filter(
    (space): space is SpaceView => space !== undefined && space.status !== 'NOT_APPLICABLE',
  )
}

export function answeredCount(spaces: SpaceView[], lines: Line[]): number {
  return spaces.filter((space) => currentResponse(lines, space.spaceCode)).length
}
