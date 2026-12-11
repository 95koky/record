import { NavLink } from 'react-router'
import Icon, { type IconName } from './Icon'

/** 임차인 앱 아래 탭. 라벨·아이콘·순서는 프로토타입 tabbar() 와 같다(홈·기록·내 정보) */
const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/status', label: '홈', icon: 'home' },
  { to: '/archive', label: '기록', icon: 'image' },
  { to: '/settings', label: '내 정보', icon: 'user' },
]

export default function TabBar() {
  return (
    <nav className="bj-tabbar" aria-label="주요 화면">
      {TABS.map((tab) => (
        <NavLink key={tab.to} to={tab.to} className="bj-tab">
          <Icon name={tab.icon} />
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}
