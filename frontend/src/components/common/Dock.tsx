import type { ReactNode } from 'react'

/** 화면 맨 아래에 붙는 버튼 자리. hint 는 버튼 위 한 줄 안내 */
export default function Dock({ hint, children }: { hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="bj-dock">
      {hint ? <p className="bj-dock-hint">{hint}</p> : null}
      <div className="bj-dock-btns">{children}</div>
    </div>
  )
}
