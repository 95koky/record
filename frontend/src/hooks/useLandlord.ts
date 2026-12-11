import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deliveryService } from '@/services/api/deliveryService'
import { toApiFailure } from '@/services/api/errors'
import type { DeliverySchemas } from '@/types/api'

type RecordView = DeliverySchemas['LandlordRecordView']
type ResponseLine = DeliverySchemas['LandlordResponseLine']

/** 링크 값은 쿼리 키에도 쓰지만 메모리 안에만 있고 밖으로 나가지 않는다(NFR-10) */
const landingKey = (token: string) => ['landlord', 'landing', token] as const
const recordKey = (token: string) => ['landlord', 'record', token] as const

/** L-01: 로그인 전 첫 화면 6줄. 열 수 없는 링크(404)는 다시 시도하지 않는다 */
export function useLinkLanding(linkToken: string, enabled = true) {
  return useQuery({
    queryKey: landingKey(linkToken),
    queryFn: () => deliveryService.openShareLink(linkToken),
    enabled,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}

/** L-01: 카카오로 로그인 시작(이동 주소 받기) */
export function useStartLandlordLogin(linkToken: string) {
  return useMutation({ mutationFn: () => deliveryService.startLandlordLogin(linkToken) })
}

/** 화면 없이 뒤에서 남기는 로그인 단계(실패·취소·전화번호 로그인 누름). 실패해도 화면에 알리지 않는다 */
export function useRecordLoginEvent(linkToken: string) {
  return useMutation({
    mutationFn: (kind: DeliverySchemas['LoginEventRequest']['kind']) => deliveryService.recordLoginEvent(linkToken, kind),
  })
}

/**
 * L-03 ~ L-05: 로그인한 임대인의 기록 열람. 부르면 열람이 기록되므로 화면을 오가도 한 번만 부른다.
 * enabled 를 켠 화면에서만 요청한다.
 */
export function useSharedRecord(linkToken: string, enabled = true) {
  return useQuery({
    queryKey: recordKey(linkToken),
    queryFn: () => deliveryService.viewSharedRecord(linkToken),
    enabled,
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

/** L-04·L-05: 응답 남기기. 성공하면 받은 줄을 내 응답 목록 뒤에 붙여 화면에 바로 보인다 */
export function useSubmitResponse(linkToken: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { body: DeliverySchemas['LandlordResponseRequest']; idempotencyKey: string }) =>
      deliveryService.submitLandlordResponse(linkToken, input.body, input.idempotencyKey),
    onSuccess: (line: ResponseLine) => {
      queryClient.setQueryData<RecordView>(recordKey(linkToken), (current) => {
        if (!current) return current
        const without = current.myResponses.filter((item) => item.responseId !== line.responseId)
        return { ...current, myResponses: [...without, line] }
      })
    },
  })
}

/** L-04: 다른 의견에 붙일 사진 올리기 */
export function useUploadObjectionPhoto(linkToken: string) {
  return useMutation({ mutationFn: (file: Blob) => deliveryService.uploadObjectionPhoto(linkToken, file) })
}

/** 화면이 오류 코드로 가를 수 있게 바꿔 준다 */
export { toApiFailure }
