import { Navigate } from 'react-router'
import { useAuthStore } from '@/store'

/** 임차인 앱에서 로그인이 필요한 화면을 감싼다. 로그인 정보가 없으면 시작 화면으로 보낸다 */
export default function PrivateRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  return isAuthenticated ? <>{children}</> : <Navigate to="/welcome" replace />
}
