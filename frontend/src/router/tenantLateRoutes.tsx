import type { RouteObject } from 'react-router'
import PrivateRoute from './PrivateRoute'
import AddPage from '@/pages/tenant/AddPage'
import ArchivePage from '@/pages/tenant/ArchivePage'
import ComparePage from '@/pages/tenant/ComparePage'
import MoveOutPage from '@/pages/tenant/MoveOutPage'
import OutShootPage from '@/pages/tenant/OutShootPage'
import PreviewPage from '@/pages/tenant/PreviewPage'
import SettingsPage from '@/pages/tenant/SettingsPage'
import SharePage from '@/pages/tenant/SharePage'
import StatusPage from '@/pages/tenant/StatusPage'

const guarded = (element: React.ReactNode) => <PrivateRoute>{element}</PrivateRoute>

/** 임차인 앱 뒷부분 화면(T-10 ~ T-14, T-16 ~ T-18) */
export const tenantLateRoutes: RouteObject[] = [
  { path: 'share', element: guarded(<SharePage />) },
  { path: 'status', element: guarded(<StatusPage />) },
  { path: 'status/preview', element: guarded(<PreviewPage />) },
  { path: 'archive', element: guarded(<ArchivePage />) },
  { path: 'archive/add', element: guarded(<AddPage />) },
  { path: 'settings', element: guarded(<SettingsPage />) },
  { path: 'moveout', element: guarded(<MoveOutPage />) },
  { path: 'moveout/shoot/:space', element: guarded(<OutShootPage />) },
  { path: 'compare/:space', element: guarded(<ComparePage />) },
]
