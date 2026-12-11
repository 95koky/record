import { storeAlertDates } from '@/lib/notifications'
import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { captureService } from '@/services/api/captureService'
import { newIdempotencyKey } from '@/services/api/idempotency'
import { saveSession } from '@/features/auth/tokenStorage'
import { useAuthStore } from '@/store'
import { useDraftStore } from '@/store/draftStore'
import type { RecordSchemas } from '@/types/api'

type S = RecordSchemas

export function useTenantLogin() {
  return useMutation({
    mutationFn: (body: S['TenantLoginRequest']) => captureService.loginTenantWithKakao(body),
    onSuccess: async (result) => {
      useAuthStore.getState().setToken(result.accessToken)
      await saveSession({
        token: result.accessToken,
        memberId: result.memberId,
        expiresAt: Date.now() + result.expiresIn * 1000,
      })
    },
  })
}

export function useCreateRecord() {
  return useMutation({
    mutationFn: (body: S['HouseInfoRequest']) => captureService.createRecordWithHouseInfo(body),
    onSuccess: (result, body) => {
      useDraftStore.getState().startRecord(
        result.recordId,
        {
          address: body.address,
          addressDetail: body.addressDetail,
          moveInDate: body.moveInDate,
          moveOutDate: body.moveOutDate ?? null,
        },
        result.moveOutAlertDates,
      )
      // 퇴거 알림 날짜를 기기에 저장해 알림 예약의 기준으로 쓴다. 저장이 실패해도 기록 시작은 막지 않는다
      void storeAlertDates(result.moveOutAlertDates ?? []).catch(() => undefined)
    },
  })
}

/** 이어 하기: 서버가 기억하는 초안을 처음 한 번만 이 기기 초안에 깐다 */
export function useProgressBoard(recordId: string | null) {
  const query = useQuery({
    queryKey: ['progress', recordId, 'MOVE_IN'],
    queryFn: () => captureService.getProgressBoard(recordId!, 'MOVE_IN'),
    enabled: !!recordId,
    // 이 기기에서 방금 시작한 기록은 서버에 사진이 없으니 다시 깔지 않는다(hydratedFor)
    staleTime: Infinity,
    retry: 1,
  })
  const { data } = query
  useEffect(() => {
    if (data) useDraftStore.getState().hydrateFromBoard(data)
  }, [data])
  return query
}

export function useSetSpaceStatus(recordId: string | null) {
  return useMutation({
    mutationFn: async (input: { code: S['SpaceCode']; status: S['SpaceStatus'] }) => {
      const result = await captureService.setSpaceStatus(recordId!, input.code, { phase: 'MOVE_IN', status: input.status })
      return result
    },
    onSuccess: (_, input) => useDraftStore.getState().setSpaceStatus(input.code, input.status),
  })
}

export function useDeleteDraftPhoto() {
  return useMutation({
    mutationFn: (photoNo: string) => captureService.deleteDraftPhoto(photoNo),
    onSuccess: (_, photoNo) => useDraftStore.getState().removePhoto(photoNo),
  })
}

export function useFinalCheck(recordId: string | null) {
  return useQuery({
    queryKey: ['final-check', recordId],
    queryFn: () => captureService.getFinalCheck(recordId!),
    enabled: !!recordId,
    staleTime: 0,
  })
}

/** 확정: 사용자 동작 1번에 요청 키 1개. 같은 화면에서 다시 눌러도(재시도) 같은 키를 쓴다 */
export function useConfirmRecord(recordId: string | null) {
  const keyRef = useRef<string>(newIdempotencyKey())
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => captureService.confirmRecord(recordId!, 'MOVE_IN', keyRef.current),
    onSuccess: (result) => {
      useDraftStore.getState().setConfirmation(result)
      void queryClient.invalidateQueries({ queryKey: ['final-check', recordId] })
    },
  })
}
