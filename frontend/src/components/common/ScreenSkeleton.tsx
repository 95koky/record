import { Link } from 'react-router'
import type { ScreenMeta } from '@/router/screens'

interface Props {
  screen: ScreenMeta
  /** 목록 화면(홈)에서만 다른 화면으로 가는 링크를 보여 준다 */
  links?: ScreenMeta[]
}

/** 화면 구현 전의 골격. 프로토타입 화면 제목과 설명만 보여 준다 */
export default function ScreenSkeleton({ screen, links }: Props) {
  return (
    <main className="screen" aria-labelledby="screen-title">
      <header className="screen-head">
        <p className="screen-eyebrow">{screen.id}</p>
        <h1 id="screen-title" className="screen-title">
          {screen.title}
        </h1>
      </header>
      <section className="screen-body">
        <p>{screen.summary}</p>
        {links && (
          <ul className="screen-links">
            {links.map((item) => (
              <li key={item.id}>
                <Link className="screen-link" to={item.path.replace(':space', 'ENTRANCE')}>
                  {item.id} {item.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
