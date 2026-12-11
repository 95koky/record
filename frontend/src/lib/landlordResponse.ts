import type { DeliverySchemas } from '@/types/api'

type ResponseLine = DeliverySchemas['LandlordResponseLine']
type StatusResponse = DeliverySchemas['LandlordStatusResponse']

/** 한 공간에 해당하는 집주인 응답 중 가장 나중 것. 전체 응답(ALL)도 모든 공간에 해당한다 */
export function responseForSpace(responses: ResponseLine[], spaceCode: string): ResponseLine | undefined {
  return [...responses]
    .filter((item) => item.target.scope === 'ALL' || (item.target.scope === 'ITEM' && item.target.spaceCode === spaceCode))
    .sort((a, b) => a.respondedAt.localeCompare(b.respondedAt))
    .pop()
}

export type MoveInResponseView =
  | { kind: 'ACKNOWLEDGED' | 'OBJECTION'; text: string | null }
  | { kind: 'NONE'; note: string }

/** 비교 화면의 "입주 때 집주인 응답" 줄에 보여 줄 내용. 집주인 상태 조회 결과만으로 만든다 */
export function moveInResponseView(status: StatusResponse, spaceCode: string): MoveInResponseView {
  const line = responseForSpace(status.responses, spaceCode)
  if (line) return { kind: line.kind, text: line.kind === 'OBJECTION' ? (line.text ?? null) : null }
  if (status.stage === 'NOT_SENT') return { kind: 'NONE', note: '집주인에게 아직 보내지 않았어요' }
  if (status.stage === 'SENT_NOT_VIEWED') return { kind: 'NONE', note: '보냈지만 아직 열어 보지 않았어요' }
  return { kind: 'NONE', note: '아직 응답이 없어요' }
}
