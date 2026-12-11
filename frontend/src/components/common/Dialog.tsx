import { useId, type ReactNode } from 'react'
import { useOverlay } from './useOverlay'

interface DialogProps {
  title: string
  onClose: () => void
  /** 버튼들. 위에서부터 차례로 쌓인다 */
  actions: ReactNode
  children?: ReactNode
}

/** 가운데 뜨는 확인창. 되돌릴 수 없는 일 앞에서 한 번 더 묻는 데 쓴다 */
export default function Dialog({ title, onClose, actions, children }: DialogProps) {
  const titleId = useId()
  const ref = useOverlay(onClose)
  return (
    <div
      className="bj-scrim bj-scrim-center"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div ref={ref} className="bj-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <h2 id={titleId} className="bj-dialog-title">
          {title}
        </h2>
        {children ? <div className="bj-dialog-body">{children}</div> : null}
        <div className="bj-dialog-actions">{actions}</div>
      </div>
    </div>
  )
}
