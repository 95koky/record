import type { RouteObject } from 'react-router'
import ScreenSkeleton from '@/components/common/ScreenSkeleton'
import TenantRoot from '@/layouts/TenantRoot'
import NotFound from '@/pages/NotFound'
import TenantDevScreens from '@/pages/tenant/DevScreens'
import TenantIndex from '@/pages/tenant/Index'
import { tenantEarlyRoutes } from './tenantEarlyRoutes'
import { tenantLateRoutes } from './tenantLateRoutes'
import { TENANT_SCREENS } from './tenantScreens'

const pathOf = (route: RouteObject) => route.path ?? ''
const implemented = new Set([...tenantEarlyRoutes, ...tenantLateRoutes].map(pathOf))

/** 화면이 연결되지 않은 경로가 생기면 뼈대 화면으로 남긴다 */
const remaining: RouteObject[] = TENANT_SCREENS.map((screen) => ({
  path: screen.path.replace(/^\//, ''),
  element: <ScreenSkeleton screen={screen} />,
})).filter((route) => !implemented.has(pathOf(route)))

export const tenantRoutes: RouteObject[] = [
  {
    element: <TenantRoot />,
    children: [
      { index: true, element: <TenantIndex /> },
      ...(import.meta.env.DEV ? [{ path: 'dev/screens', element: <TenantDevScreens /> }] : []),
      ...tenantEarlyRoutes,
      ...tenantLateRoutes,
      ...remaining,
      { path: '*', element: <NotFound /> },
    ],
  },
]
