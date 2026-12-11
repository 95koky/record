import { Outlet } from 'react-router'
import { useAlertRouting, useMoveOutAlertSync } from '@/hooks/useMoveOutAlertSync'

/** 임차인 앱 모든 화면의 지붕. 알림 누르기 처리와 앱을 열 때의 알림 예약 맞추기를 한 번만 둔다 */
export default function TenantRoot() {
  useAlertRouting()
  useMoveOutAlertSync()
  return <Outlet />
}
