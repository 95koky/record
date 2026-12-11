import { useRef, useState } from 'react'
import { newIdempotencyKey } from '@/services/api/idempotency'
import type { DeliverySchemas } from '@/types/api'
import { toApiFailure, useSubmitResponse } from './useLandlord'

type Body = DeliverySchemas['LandlordResponseRequest']

/**
 * 응답 보내기. 같은 내용은 실패 뒤 다시 눌러도 같은 요청 키로 보내고(두 줄로 쌓이지 않게),
 * 성공하면 그 키를 버린다. 내용이 바뀌면 새 키를 쓴다(부록 B-1).
 */
export function useResponseSender(linkToken: string) {
  const mutation = useSubmitResponse(linkToken)
  const keys = useRef(new Map<string, string>())
  const [errorCode, setErrorCode] = useState<{ code: string; status: number | null; message: string } | null>(null)

  const send = (body: Body): Promise<boolean> => {
    const signature = JSON.stringify(body)
    const key = keys.current.get(signature) ?? newIdempotencyKey()
    keys.current.set(signature, key)
    setErrorCode(null)
    return new Promise((resolve) => {
      mutation.mutate(
        { body, idempotencyKey: key },
        {
          onSuccess: () => {
            keys.current.delete(signature)
            resolve(true)
          },
          onError: (error) => {
            const failure = toApiFailure(error)
            setErrorCode({ code: failure.code, status: failure.status, message: failure.message })
            resolve(false)
          },
        },
      )
    })
  }

  /** 여러 건을 차례로 보낸다. 하나라도 실패하면 거기서 멈추고 false. 다시 누르면 같은 키로 이어 보낸다 */
  const sendEach = async (bodies: Body[]): Promise<boolean> => {
    for (const body of bodies) {
      if (!(await send(body))) return false
    }
    return true
  }

  return { send, sendEach, isPending: mutation.isPending, error: errorCode, clearError: () => setErrorCode(null) }
}

/** 응답 오류를 임대인에게 보여 줄 문장으로 바꾼다(부록 B-4) */
export function responseErrorText(error: { code: string; message: string } | null): string | null {
  if (!error) return null
  switch (error.code) {
    case 'NOT_BOUND_ACCOUNT':
      return '이 링크를 처음 연 카카오 계정으로만 응답할 수 있어요'
    case 'OWNER_PREVIEW_ONLY':
      return '내 기록을 미리 보는 중이라 응답은 남길 수 없어요'
    case 'LINK_UNAVAILABLE':
      return '열 수 없는 링크가 됐어요. 보내신 분께 새 링크를 부탁해 주세요'
    default:
      return error.message
  }
}
