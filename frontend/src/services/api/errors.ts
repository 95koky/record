import axios from 'axios'
import type { ApiFailure, ErrorResponse } from '@/types/api'

function isErrorResponse(value: unknown): value is ErrorResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ErrorResponse).code === 'string' &&
    typeof (value as ErrorResponse).message === 'string'
  )
}

/** axios 오류를 화면이 code 로 가를 수 있는 모양으로 바꾼다(부록 B-4) */
export function toApiFailure(error: unknown): ApiFailure {
  if (axios.isAxiosError(error)) {
    if (error.response && isErrorResponse(error.response.data)) {
      const { code, message, details, fieldErrors, traceId } = error.response.data
      return { status: error.response.status, code, message, details, fieldErrors, traceId }
    }
    if (!error.response) {
      return { status: null, code: 'NETWORK_ERROR', message: '인터넷 연결을 확인하고 다시 시도해 주세요' }
    }
    return { status: error.response.status, code: 'UNKNOWN_ERROR', message: '잠시 뒤에 다시 시도해 주세요' }
  }
  return { status: null, code: 'UNKNOWN_ERROR', message: '잠시 뒤에 다시 시도해 주세요' }
}
