import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { buildAlertPlan, canScheduleAlerts, isAlertEnabled, loadAlertDates, onAlertTapped, rescheduleAlerts } from '@/lib/notifications'
import { useAuthStore } from '@/store'
import { useCurrentRecord } from './useTenantLate'

/** T-15: 예약 알림을 누르면 퇴거 진행판으로 간다(앱에서만) */
export function useAlertRouting() {
  const navigate = useNavigate()
  useEffect(() => {
    if (!canScheduleAlerts()) return
    let remove: (() => void) | undefined
    let cancelled = false
    void onAlertTapped(() => navigate('/moveout')).then((stop) => {
      if (cancelled) stop()
      else remove = stop
    })
    return () => {
      cancelled = true
      remove?.()
    }
  }, [navigate])
}

/** 앱을 열 때·로그인 직후마다 알림 예약을 전부 지우고 앞으로 올 것만 다시 예약한다(부록 B-5). 알림을 꺼 둔 사람은 건드리지 않는다 */
export function useMoveOutAlertSync() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const { record } = useCurrentRecord()
  const deadline = record?.additionOpen ? record.additionDeadline : undefined
  const recordId = record?.recordId

  useEffect(() => {
    if (!isAuthenticated || !recordId || !canScheduleAlerts()) return
    let cancelled = false
    void (async () => {
      if (!(await isAlertEnabled())) return
      const dates = await loadAlertDates()
      if (cancelled) return
      await rescheduleAlerts(buildAlertPlan(dates, deadline, new Date()))
    })()
    return () => {
      cancelled = true
    }
  }, [isAuthenticated, recordId, deadline])
}
