import type { ReactNode } from 'react'
import Icon from './Icon'

interface AppBarProps {
  title: string
  /** 있으면 왼쪽에 뒤로 가기 버튼을 둔다 */
  onBack?: () => void
  backLabel?: string
  right?: ReactNode
  /** 제목을 왼쪽에 붙인다(탭 화면) */
  left?: boolean
}

export default function AppBar({ title, onBack, backLabel = '뒤로', right, left = false }: AppBarProps) {
  return (
    <header className="bj-appbar">
      {onBack ? (
        <button type="button" className="bj-iconbtn" onClick={onBack} aria-label={backLabel}>
          <Icon name="left" />
        </button>
      ) : (
        <span className="bj-appbar-spacer" />
      )}
      <h1 className={`bj-appbar-title${left ? ' bj-appbar-title-left' : ''}`}>{title}</h1>
      {right ?? <span className="bj-appbar-spacer" />}
    </header>
  )
}
