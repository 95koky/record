import type { ReactNode } from 'react'
import Icon, { type IconName } from './Icon'

export type ChipTone = 'plain' | 'ok' | 'flaw' | 'navy' | 'red' | 'add'

/** 짧은 상태 표시. 색만으로 뜻을 전하지 않도록 글자(또는 아이콘+글자)를 항상 함께 쓴다 */
export default function Chip({ tone = 'plain', icon, children }: { tone?: ChipTone; icon?: IconName; children: ReactNode }) {
  return (
    <span className={`bj-chip${tone === 'plain' ? '' : ` bj-chip-${tone}`}`}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </span>
  )
}
