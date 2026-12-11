import type { RouteObject } from 'react-router'
import PrivateRoute from './PrivateRoute'
import BoardPage from '@/pages/tenant/BoardPage'
import DetailPage from '@/pages/tenant/DetailPage'
import GuidePage from '@/pages/tenant/GuidePage'
import HousePage from '@/pages/tenant/HousePage'
import ReviewPage from '@/pages/tenant/ReviewPage'
import SealedPage from '@/pages/tenant/SealedPage'
import ShootPage from '@/pages/tenant/ShootPage'
import WelcomePage from '@/pages/tenant/WelcomePage'

const guarded = (element: React.ReactNode) => <PrivateRoute>{element}</PrivateRoute>

/** 임차인 앱 앞부분 화면(T-01 ~ T-09). 경로는 dev-plan 5-2 의 라우트 묶음과 같다 */
export const tenantEarlyRoutes: RouteObject[] = [
  { path: 'welcome', element: <WelcomePage /> },
  { path: 'house', element: guarded(<HousePage />) },
  { path: 'guide', element: guarded(<GuidePage />) },
  { path: 'record', element: guarded(<BoardPage />) },
  { path: 'record/shoot/:space', element: guarded(<ShootPage />) },
  { path: 'record/shoot/:space/detail', element: guarded(<DetailPage />) },
  { path: 'record/review', element: guarded(<ReviewPage />) },
  { path: 'record/sealed', element: guarded(<SealedPage />) },
]
