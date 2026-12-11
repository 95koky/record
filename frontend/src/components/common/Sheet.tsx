import { useId, type ReactNode } from 'react'
import { useOverlay } from './useOverlay'

interface SheetProps {
  title: string
  onClose: () => void
  children: ReactNode
}

/** 아래에서 올라오는 창. 바깥을 누르거나 Esc 를 누르면 닫힌다 */
export default function Sheet({ title, onClose, children }: SheetProps) {
  const titleId = useId()
  const ref = useOverlay(onClose)
  return (
    <div
      className="bj-scrim"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div ref={ref} className="bj-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="bj-grab" aria-hidden="true" />
        <h2 id={titleId} className="bj-sheet-title">
          {title}
        </h2>
        <div className="bj-sheet-body">{children}</div>
      </div>
    </div>
  )
}
