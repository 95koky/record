import type { ReactNode } from 'react'
import Icon, { type IconName } from './Icon'

interface NoteProps {
  tone?: 'info' | 'warn' | 'plain' | 'danger'
  icon?: IconName
  /** 오류·막힘처럼 바로 알려야 하면 alert, 평소 안내는 비워 둔다 */
  live?: boolean
  children: ReactNode
}

export default function Note({ tone = 'info', icon = 'info', live = false, children }: NoteProps) {
  const toneClass = tone === 'info' ? '' : ` bj-note-${tone}`
  return (
    <div className={`bj-note${toneClass}`} role={live ? 'alert' : undefined}>
      <Icon name={icon} />
      <span>{children}</span>
    </div>
  )
}
