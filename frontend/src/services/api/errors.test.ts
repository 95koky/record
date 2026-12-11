import { AxiosError, type AxiosResponse } from 'axios'
import { describe, expect, it } from 'vitest'
import { toApiFailure } from './errors'

describe('toApiFailure', () => {
  it('서버 오류 응답의 code 와 안내 문구를 그대로 넘긴다', () => {
    const response = {
      status: 409,
      data: { code: 'RECORD_LOCKED', message: '확정된 기록은 바꿀 수 없어요', traceId: 'abc' },
    } as AxiosResponse
    const error = new AxiosError('conflict', 'ERR_BAD_REQUEST', undefined, undefined, response)
    expect(toApiFailure(error)).toMatchObject({ status: 409, code: 'RECORD_LOCKED', traceId: 'abc' })
  })

  it('응답이 없으면 NETWORK_ERROR 로 바꾼다', () => {
    const error = new AxiosError('Network Error', 'ERR_NETWORK')
    expect(toApiFailure(error)).toMatchObject({ status: null, code: 'NETWORK_ERROR' })
  })
})
