import { Navigate } from 'react-router'
import { Button, Loading, Note } from '@/components/common'
import { startDestination } from '@/features/auth/startDestination'
import { useMyRecords } from '@/hooks/useTenantLate'
import { failureText } from '@/lib/errorText'
import { toApiFailure } from '@/services/api/errors'
import { useAuthStore } from '@/store'

/**
 * 앱 시작 주소(`/`). 로그인 정보가 없으면 시작 화면, 있으면 내 기록을 보고 이어 할 화면으로 보낸다.
 * 기록 목록을 못 불러오면 안내와 다시 시도를 보여 준다(화면 목록은 개발 모드의 /dev/screens 에만 있다).
 */
export default function TenantIndex() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const records = useMyRecords()

  if (!isAuthenticated) return <Navigate to="/welcome" replace />
  if (records.isPending) return <Loading />
  if (records.isError) {
    return (
      <main className="bj-page">
        <div className="bj-pad bj-mt32">
          <Note tone="danger" icon="alert" live>
            {failureText(toApiFailure(records.error))}
          </Note>
          <div className="bj-mt16">
            <Button onClick={() => void records.refetch()}>다시 시도</Button>
          </div>
        </div>
      </main>
    )
  }
  return <Navigate to={startDestination(records.data.records)} replace />
}
