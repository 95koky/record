import type { components as RecordComponents } from './generated/record-service'
import type { components as DeliveryComponents } from './generated/delivery-service'

export type { paths as RecordPaths, operations as RecordOperations } from './generated/record-service'
export type { paths as DeliveryPaths, operations as DeliveryOperations } from './generated/delivery-service'

export type RecordSchemas = RecordComponents['schemas']
export type DeliverySchemas = DeliveryComponents['schemas']

/** 두 서비스 yaml 에 같은 정의로 들어 있는 공통 오류 응답 */
export type ErrorResponse = RecordSchemas['ErrorResponse']
export type ErrorCode = RecordSchemas['ErrorCode']

/** 서버가 답하지 못한 경우(끊김·시간 초과)에 화면이 쓰는 코드 */
export type ClientErrorCode = 'NETWORK_ERROR' | 'UNKNOWN_ERROR'

export interface ApiFailure {
  status: number | null
  code: ErrorCode | ClientErrorCode
  message: string
  details?: ErrorResponse['details']
  /** 입력 칸별 검사 실패(VALIDATION_FAILED). 칸 이름은 서버 모델의 camelCase 별칭 */
  fieldErrors?: ErrorResponse['fieldErrors']
  traceId?: string
}
