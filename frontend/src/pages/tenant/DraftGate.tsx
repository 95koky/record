import type { ReactNode } from 'react'
import { Button, Loading, Note } from '@/components/common'
import { failureMessage } from '@/features/capture/messages'
import { useProgressBoard } from '@/hooks/tenant/useTenantApi'
import { toApiFailure } from '@/services/api/errors'
import { useDraftStore } from '@/store/draftStore'

/**
 * 새로고침하거나 주소로 바로 연 화면은 이 기기 초안이 비어 있다. 서버가 기억하는 진행판을 먼저 불러
 * 초안에 깐 뒤에 화면을 그린다. 이 기기에서 방금 시작한 기록은 이미 깔려 있어 바로 지나간다.
 * (기록이 아직 없으면 각 화면이 알아서 /record 로 안내한다)
 */
export default function DraftGate({ children }: { children: ReactNode }) {
  const recordId = useDraftStore((state) => state.recordId)
  const hydratedFor = useDraftStore((state) => state.hydratedFor)
  const board = useProgressBoard(recordId)

  if (!recordId || hydratedFor === recordId) return <>{children}</>
  if (board.isError) {
    return (
      <main className="bj-page">
        <div className="bj-pad bj-mt32">
          <Note tone="danger" icon="alert" live>{failureMessage(toApiFailure(board.error))}</Note>
          <div className="bj-mt16"><Button onClick={() => void board.refetch()}>다시 시도</Button></div>
        </div>
      </main>
    )
  }
  return <Loading text="기록을 불러오는 중이에요" />
}
