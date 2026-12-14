import type { RouteObject } from 'react-router'
import LandlordLayout from '@/layouts/LandlordLayout'
import NotFound from '@/pages/NotFound'
import AppReturnPage from '@/pages/landlord/AppReturnPage'
import DonePage from '@/pages/landlord/DonePage'
import LandlordIndex from '@/pages/landlord/Index'
import LinkPage from '@/pages/landlord/LinkPage'
import RecordPage from '@/pages/landlord/RecordPage'
import RespondPage from '@/pages/landlord/RespondPage'

/**
 * 임대인 웹: L-01 링크 첫 화면(L-02 열 수 없음 포함) · L-03 열람 · L-04 확인·다른 의견 · L-05 응답 완료 (dev-plan 5-3)
 * + 임차인 앱 카카오 로그인 복귀용 중간 화면(app/kakao-callback). 임대인 웹과 같은 주소에서 제공한다
 */
export const landlordRoutes: RouteObject[] = [
  { index: true, element: <LandlordIndex /> },
  { path: 'app/kakao-callback', element: <AppReturnPage /> },
  {
    element: <LandlordLayout />,
    children: [
      { path: 'l/:linkToken', element: <LinkPage /> },
      { path: 'l/:linkToken/record', element: <RecordPage /> },
      { path: 'l/:linkToken/respond', element: <RespondPage /> },
      { path: 'l/:linkToken/done', element: <DonePage /> },
    ],
  },
  { path: '*', element: <NotFound /> },
]

