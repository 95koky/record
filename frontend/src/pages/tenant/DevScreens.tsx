import ScreenSkeleton from '@/components/common/ScreenSkeleton'
import { TENANT_SCREENS } from '@/router/tenantScreens'

/** 개발 모드에서만 열리는 임차인 앱 화면 목록(/dev/screens). 배포 번들에는 들어가지 않는다 */
export default function TenantDevScreens() {
  return (
    <ScreenSkeleton
      screen={{ id: '임차인 앱', path: '/dev/screens', title: '방증', summary: '개발용 화면 목록' }}
      links={TENANT_SCREENS}
    />
  )
}
