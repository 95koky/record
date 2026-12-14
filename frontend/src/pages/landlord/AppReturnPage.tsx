import { useEffect, useMemo } from 'react'
import { useLocation } from 'react-router'
import { externalNavigation } from '@/lib/navigation'

/** 앱 매니페스트의 딥링크 입구(AndroidManifest.xml `bangjeung://kakao-callback`)와 같아야 한다 */
export const APP_RETURN_BASE = 'bangjeung://kakao-callback'

// 카카오가 돌려주는 값 중 앱이 읽는 것만 넘긴다(parseKakaoCallback 은 code·state·error 만 본다)
const PASS_KEYS = ['code', 'state', 'error', 'error_description'] as const

/**
 * 카카오 로그인 뒤 돌아올 https 주소(KAKAO_APP_REDIRECT_URI = https://{도메인}/app/kakao-callback)의 중간 화면.
 * 카카오는 https 주소로만 돌려보내므로, 이 화면이 받은 값을 그대로 앱 딥링크로 넘겨 앱을 다시 연다.
 * 넘길 곳은 앱 주소 하나로 고정이라 바깥 사이트로 보내는 데 쓰일 수 없다.
 */
export function buildAppReturnUrl(search: string): string | null {
  const incoming = new URLSearchParams(search)
  const outgoing = new URLSearchParams()
  for (const key of PASS_KEYS) {
    const value = incoming.get(key)
    if (value) outgoing.set(key, value)
  }
  if (!outgoing.has('code') && !outgoing.has('error')) return null
  return `${APP_RETURN_BASE}?${outgoing.toString()}`
}

export default function AppReturnPage() {
  const { search } = useLocation()
  const target = useMemo(() => buildAppReturnUrl(search), [search])

  useEffect(() => {
    if (target) externalNavigation.go(target)
  }, [target])

  return (
    <main className="screen" aria-labelledby="app-return-title">
      <header className="screen-head">
        <h1 id="app-return-title" className="screen-title">
          {target ? '방증 앱으로 돌아가요' : '잘못 들어온 주소예요'}
        </h1>
      </header>
      <section className="screen-body">
        {target ? (
          <>
            <p>앱이 자동으로 열리지 않으면 아래 버튼을 눌러 주세요.</p>
            <p className="bj-mt8">
              <a className="bj-btn bj-btn-primary" href={target}>
                방증 앱 열기
              </a>
            </p>
          </>
        ) : (
          <p>방증 앱에서 카카오 로그인을 다시 시작해 주세요.</p>
        )}
      </section>
    </main>
  )
}
