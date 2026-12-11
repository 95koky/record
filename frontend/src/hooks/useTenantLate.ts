import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { captureService } from '@/services/api/captureService'
import { deliveryService } from '@/services/api/deliveryService'
import { recordLateService } from '@/services/api/recordLateService'
import type { DeliverySchemas, RecordSchemas } from '@/types/api'
import { useAuthStore } from '@/store'

type RecordSummary = RecordSchemas['RecordSummary']

const keys = {
  records: ['tenant', 'records'] as const,
  status: (recordId: string) => ['tenant', 'landlord-status', recordId] as const,
  preview: (recordId: string) => ['tenant', 'owner-preview', recordId] as const,
  share: (recordId: string, kind: string) => ['tenant', 'share-link', recordId, kind] as const,
  progress: (recordId: string, phase: string) => ['tenant', 'progress', recordId, phase] as const,
  comparison: (recordId: string) => ['tenant', 'comparison', recordId] as const,
  original: (photoNo: string) => ['tenant', 'original', photoNo] as const,
}

/** 가장 최근에 입주 기록을 확정한 기록. 확정한 것이 없으면 첫 번째 기록 */
export function pickCurrentRecord(records: RecordSummary[]): RecordSummary | undefined {
  const confirmed = records.filter((record) => record.moveInConfirmedAt)
  confirmed.sort((a, b) => (b.moveInConfirmedAt ?? '').localeCompare(a.moveInConfirmedAt ?? ''))
  return confirmed[0] ?? records[0]
}

/** T-12·T-14: 내 기록 목록 */
export function useMyRecords(enabled = true) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  return useQuery({
    queryKey: keys.records,
    queryFn: () => recordLateService.getMyRecords(),
    enabled: enabled && isAuthenticated,
  })
}

/** 지금 보는 기록 하나(집 주소·마감일·공간 사진을 담은 요약) */
export function useCurrentRecord() {
  const query = useMyRecords()
  const record = useMemo(() => (query.data ? pickCurrentRecord(query.data.records) : undefined), [query.data])
  return { ...query, record }
}

/** T-11: 집주인 상태(6단계) */
export function useLandlordStatus(recordId: string | undefined) {
  return useQuery({
    queryKey: keys.status(recordId ?? ''),
    queryFn: () => deliveryService.getLandlordStatus(recordId as string),
    enabled: Boolean(recordId),
    refetchOnWindowFocus: true,
  })
}

/** T-11: 집주인 화면으로 보기 */
export function useOwnerPreview(recordId: string | undefined) {
  return useQuery({
    queryKey: keys.preview(recordId ?? ''),
    queryFn: () => deliveryService.getOwnerPreview(recordId as string),
    enabled: Boolean(recordId),
    retry: false,
  })
}

/** T-10: 링크와 메시지 초안(없으면 만든다. 같은 링크가 고정으로 돌아온다) */
export function useShareDraft(recordId: string | undefined, draftKind: DeliverySchemas['ShareLinkRequest']['draftKind']) {
  return useQuery({
    queryKey: keys.share(recordId ?? '', draftKind),
    queryFn: () => deliveryService.getOrCreateShareLink(recordId as string, draftKind),
    enabled: Boolean(recordId),
    staleTime: Infinity,
    retry: false,
  })
}

/** T-10: 보냈다고 남기기 */
export function useRecordDelivery(recordId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { body: DeliverySchemas['DeliveryRequest']; idempotencyKey: string }) =>
      deliveryService.recordDelivery(recordId as string, input.body, input.idempotencyKey),
    onSuccess: () => {
      if (recordId) void queryClient.invalidateQueries({ queryKey: keys.status(recordId) })
    },
  })
}

/** T-11: 새 링크 만들기 */
export function useReissueLink(recordId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deliveryService.reissueShareLink(recordId as string),
    onSuccess: () => {
      if (!recordId) return
      void queryClient.invalidateQueries({ queryKey: keys.status(recordId) })
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'share-link', recordId] })
    },
  })
}

/** T-11: 열람 계정 풀기 */
export function useUnbindViewer(recordId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deliveryService.unbindLinkViewer(recordId as string),
    onSuccess: () => {
      if (recordId) void queryClient.invalidateQueries({ queryKey: keys.status(recordId) })
    },
  })
}

/** O-07: 사진 원본을 볼 짧은 기한 주소. 사진을 누른 뒤에만 받는다 */
export function useOriginalUrl(photoNo: string | undefined) {
  return useQuery({
    queryKey: keys.original(photoNo ?? ''),
    queryFn: () => recordLateService.issueOriginalReadUrl(photoNo as string),
    enabled: Boolean(photoNo),
    retry: false,
    // 읽기 주소는 600초 뒤 만료되므로 오래 붙잡지 않는다
    staleTime: 5 * 60 * 1000,
  })
}

/** O-08: 퇴거 예정일 바꾸기 */
export function useChangeMoveOutDate(recordId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (moveOutDate: string) => recordLateService.changeMoveOutDate(recordId as string, moveOutDate),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.records }),
  })
}

/** T-16: 퇴거 진행판 */
export function useProgressBoard(recordId: string | undefined, phase: 'MOVE_IN' | 'MOVE_OUT') {
  return useQuery({
    queryKey: keys.progress(recordId ?? '', phase),
    queryFn: () => recordLateService.getProgressBoard(recordId as string, phase),
    enabled: Boolean(recordId),
  })
}

/** O-13: 퇴거 확정 */
export function useConfirmMoveOut(recordId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (idempotencyKey: string) => recordLateService.confirmRecord(recordId as string, 'MOVE_OUT', idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.records })
      if (recordId) void queryClient.invalidateQueries({ queryKey: ['tenant', 'progress', recordId] })
    },
  })
}

/** T-13: 추가 기록 등록. 기록 목록과 비교를 다시 불러오게 한다 */
export function useRegisterAddition(recordId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { body: RecordSchemas['AdditionRequest']; idempotencyKey: string }) =>
      recordLateService.registerAddition(recordId as string, input.body, input.idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.records })
      if (recordId) void queryClient.invalidateQueries({ queryKey: keys.comparison(recordId) })
    },
  })
}

/** T-17: 한 공간의 퇴거 사진을 마친 뒤 공간 상태를 정하고 진행판을 다시 불러오게 한다 */
export function useSetMoveOutSpaceStatus(recordId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { code: RecordSchemas['SpaceCode']; status: RecordSchemas['SpaceStatus'] }) =>
      captureService.setSpaceStatus(recordId as string, input.code, { phase: 'MOVE_OUT', status: input.status }),
    onSuccess: () => {
      if (recordId) void queryClient.invalidateQueries({ queryKey: ['tenant', 'progress', recordId] })
    },
  })
}

/** T-18: 입주·퇴거 비교 */
export function useComparison(recordId: string | undefined) {
  return useQuery({
    queryKey: keys.comparison(recordId ?? ''),
    queryFn: () => recordLateService.getMoveInOutComparison(recordId as string),
    enabled: Boolean(recordId),
  })
}

/** T-14: 알림 켜기·끄기와 예약. 앱이 아닌 곳에서는 켜기를 막는다 */
export function useAlertSetting() {
  return useQuery({
    queryKey: ['tenant', 'alert-setting'],
    queryFn: async () => {
      const { canScheduleAlerts, isAlertEnabled } = await import('@/lib/notifications')
      return { available: canScheduleAlerts(), enabled: await isAlertEnabled() }
    },
    staleTime: Infinity,
  })
}

export function useToggleAlert(additionDeadline: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (next: boolean) => {
      const n = await import('@/lib/notifications')
      if (!next) {
        await n.cancelAlerts()
        await n.setAlertEnabled(false)
        return { granted: true, enabled: false }
      }
      const granted = await n.requestAlertPermission()
      if (!granted) return { granted: false, enabled: false }
      await n.setAlertEnabled(true)
      await n.rescheduleAlerts(n.buildAlertPlan(await n.loadAlertDates(), additionDeadline, new Date()))
      return { granted: true, enabled: true }
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tenant', 'alert-setting'] }),
  })
}

/** 퇴거 예정일을 바꾼 뒤 서버가 새로 계산해 준 알림 날짜로 예약을 다시 맞춘다 */
export async function syncAlertsAfterDateChange(dates: string[], additionDeadline: string | undefined): Promise<void> {
  const n = await import('@/lib/notifications')
  await n.storeAlertDates(dates)
  if (n.canScheduleAlerts() && (await n.isAlertEnabled())) {
    await n.rescheduleAlerts(n.buildAlertPlan(dates, additionDeadline, new Date()))
  }
}
