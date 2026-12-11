import type { RecordSchemas } from '@/types/api'
import { recordClient } from './client'
import { idempotencyHeader } from './idempotency'

type Schemas = RecordSchemas

/** 기록 서비스(REC) 중 보내기 이후 화면(모아 보기·설정·퇴거 진행판·비교)이 쓰는 호출 */
export const recordLateService = {
  /** getMyRecords: 내 기록 목록(공간별 사진 포함) */
  getMyRecords: async (): Promise<Schemas['MyRecordsResponse']> => {
    const { data } = await recordClient.get<Schemas['MyRecordsResponse']>('/me/records')
    return data
  },

  /** issueOriginalReadUrl: 사진 원본을 볼 짧은 기한 주소 */
  issueOriginalReadUrl: async (photoNo: string): Promise<Schemas['PhotoReadUrl']> => {
    const { data } = await recordClient.get<Schemas['PhotoReadUrl']>(`/photos/${photoNo}/original-url`)
    return data
  },

  /** changeMoveOutDate: 퇴거 예정일 바꾸기(알림 날짜가 새로 계산돼 돌아옴) */
  changeMoveOutDate: async (recordId: string, moveOutDate: string): Promise<Schemas['MoveOutDateResponse']> => {
    const { data } = await recordClient.patch<Schemas['MoveOutDateResponse']>(`/records/${recordId}/move-out-date`, {
      moveOutDate,
    } satisfies Schemas['MoveOutDateRequest'])
    return data
  },

  /** getProgressBoard: 진행판(퇴거 진행판은 phase=MOVE_OUT) */
  getProgressBoard: async (recordId: string, phase: 'MOVE_IN' | 'MOVE_OUT'): Promise<Schemas['ProgressBoardResponse']> => {
    const { data } = await recordClient.get<Schemas['ProgressBoardResponse']>(`/records/${recordId}/progress`, {
      params: { phase },
    })
    return data
  },

  /** confirmRecord: 확정·잠금(퇴거 확정은 phase=MOVE_OUT). 같은 키로만 다시 보낸다 */
  confirmRecord: async (
    recordId: string,
    phase: 'MOVE_IN' | 'MOVE_OUT',
    idempotencyKey: string,
  ): Promise<Schemas['ConfirmRecordResponse']> => {
    const { data } = await recordClient.post<Schemas['ConfirmRecordResponse']>(
      `/records/${recordId}/confirm`,
      { phase } satisfies Schemas['ConfirmRecordRequest'],
      { headers: idempotencyHeader(idempotencyKey) },
    )
    return data
  },

  /** getMoveInOutComparison: 입주·퇴거 같은 공간 짝 */
  getMoveInOutComparison: async (recordId: string): Promise<Schemas['ComparisonResponse']> => {
    const { data } = await recordClient.get<Schemas['ComparisonResponse']>(`/records/${recordId}/comparison`)
    return data
  },

  /** registerAddition: 입주 7일 안 추가 기록 등록(바로 잠금). 같은 키로만 다시 보낸다 */
  registerAddition: async (
    recordId: string,
    body: Schemas['AdditionRequest'],
    idempotencyKey: string,
  ): Promise<Schemas['AdditionResponse']> => {
    const { data } = await recordClient.post<Schemas['AdditionResponse']>(`/records/${recordId}/additions`, body, {
      headers: idempotencyHeader(idempotencyKey),
    })
    return data
  },
}
