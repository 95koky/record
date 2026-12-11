import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import Note from './Note'

/** 못 불러온 사진이 더 늘지 않고 이만큼 지나면 숫자를 보여 준다(올라가는 중간 숫자와 화면 밀림을 피함) */
export const PHOTO_FAILURE_SETTLE_MS = 700

interface PhotoFailureValue {
  count: number
  report: (src: string) => void
}

const PhotoFailureContext = createContext<PhotoFailureValue | null>(null)

/** 사진이 여러 장 있는 화면을 감싼다. 못 불러온 칸은 조용히 그림만 보이고, 안내 글은 화면에 한 번만 나온다 */
export function PhotoFailureScope({ children }: { children: ReactNode }) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  const report = useCallback((src: string) => {
    setFailed((prev) => (prev.has(src) ? prev : new Set(prev).add(src)))
  }, [])
  const [settled, setSettled] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(failed.size), PHOTO_FAILURE_SETTLE_MS)
    return () => clearTimeout(timer)
  }, [failed])
  const value = useMemo(() => ({ count: settled, report }), [settled, report])
  return <PhotoFailureContext.Provider value={value}>{children}</PhotoFailureContext.Provider>
}

/** 스코프 안에서 불러오지 못한 사진 칸이 하나라도 있으면 안내를 한 번만 보여 준다 */
export function PhotoFailureNotice() {
  const value = useContext(PhotoFailureContext)
  if (!value || value.count === 0) return null
  return (
    <div className="bj-pad bj-mt12" style={{ paddingBottom: 8 }}>
      <Note tone="warn" icon="alert" live>
        {value.count === 1 ? '사진 1장을 불러오지 못했어요.' : `사진 ${value.count}장을 불러오지 못했어요.`} 인터넷 연결을 확인하고 화면을 다시 열어 주세요
      </Note>
    </div>
  )
}

export function usePhotoFailureReport(): ((src: string) => void) | null {
  return useContext(PhotoFailureContext)?.report ?? null
}
