const AUTHORIZE_URL = 'https://kauth.kakao.com/oauth/authorize'

export interface KakaoAuthConfig {
  clientId: string
  redirectUri: string
}

/** 앱이 카카오 인가 주소를 조립한다(D-19). 비밀 키는 쓰지 않고, 공개 앱 키와 돌아올 주소, 확인용 state 만 넣는다 */
export function buildKakaoAuthorizeUrl(config: KakaoAuthConfig, state: string): string {
  const query = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    state,
  })
  return `${AUTHORIZE_URL}?${query.toString()}`
}

export function newLoginState(): string {
  return crypto.randomUUID()
}

export type KakaoCallback =
  | { kind: 'code'; code: string }
  | { kind: 'failed'; reason: 'cancelled' | 'state_mismatch' | 'no_code' }
  | { kind: 'ignored' }

/**
 * 딥링크로 돌아온 주소를 읽는다. 로그인 요청 때 만든 state 와 같을 때만 인가 코드를 받는다.
 * 카카오 돌아오기와 상관없는 딥링크는 ignored.
 */
export function parseKakaoCallback(url: string, expectedState: string | null): KakaoCallback {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return { kind: 'ignored' }
  }
  const params = parsed.searchParams
  const code = params.get('code')
  const error = params.get('error')
  if (!code && !error) return { kind: 'ignored' }
  if (!expectedState || params.get('state') !== expectedState) return { kind: 'failed', reason: 'state_mismatch' }
  if (error) return { kind: 'failed', reason: 'cancelled' }
  if (!code) return { kind: 'failed', reason: 'no_code' }
  return { kind: 'code', code }
}

/** 앱이 열릴 때 이 딥링크가 우리 로그인 복귀인지 간단히 확인할 때 쓴다 */
export function nextScreenPath(nextScreen: 'HOUSE_INFO' | 'PROGRESS_BOARD' | 'RECORD_LIST'): string {
  switch (nextScreen) {
    case 'HOUSE_INFO':
      return '/house'
    case 'PROGRESS_BOARD':
      return '/record'
    case 'RECORD_LIST':
      return '/archive'
  }
}
