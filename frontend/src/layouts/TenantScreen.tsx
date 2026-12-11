import type { ReactNode } from 'react'
import { TabBar } from '@/components/common'
import '@/pages/tenant/tenant.css'

interface TenantScreenProps {
  children: ReactNode
  /** 아래에 홈·기록·내 정보 탭을 둔다 */
  tabs?: boolean
  /** 회색 바탕(카드가 떠 보이는 화면) */
  sub?: boolean
}

/** 임차인 앱 화면의 틀. 본문은 main 하나, 아래 탭은 선택 */
export default function TenantScreen({ children, tabs = false, sub = false }: TenantScreenProps) {
  return (
    <div className={`bj-page${sub ? ' bj-page-sub' : ''}`}>
      <main className="bj-view">{children}</main>
      {tabs ? <TabBar /> : null}
    </div>
  )
}
