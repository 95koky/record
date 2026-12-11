import { useEffect } from 'react'
import { useUiStore } from '@/store'
import Icon from './Icon'

const SHOW_MS = 2400

/** uiStore 의 토스트를 보여 준다. 앱 맨 위(App)에 한 번만 둔다 */
export default function ToastHost() {
  const toast = useUiStore((state) => state.toast)
  const clearToast = useUiStore((state) => state.clearToast)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(clearToast, SHOW_MS)
    return () => clearTimeout(timer)
  }, [toast, clearToast])

  return (
    <div role="status" aria-live="polite">
      {toast ? (
        <div className="bj-toast" key={toast.id}>
          <Icon name="check" />
          {toast.text}
        </div>
      ) : null}
    </div>
  )
}
