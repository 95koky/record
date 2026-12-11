// Mock 개발용. 카카오 크리덴셜(앱 키·돌아올 주소)이 없는 동안 카카오 화면을 건너뛰고 Prism 로그인 응답을 받는다.
// API_MODE=server 에서는 isMockLogin 이 false 라 쓰이지 않는다. Mock 환경 복귀용으로 남겨 둔다(지우지 않음).
import { getRuntimeConfig } from '@/config/runtime'

export function isMockLogin(): boolean {
  const config = getRuntimeConfig()
  return config.API_MODE === 'mock' && (!config.KAKAO_CLIENT_ID || !config.KAKAO_APP_REDIRECT_URI)
}

/** Prism 은 코드를 따지지 않는다. 한 번 쓰는 값처럼 매번 새로 만든다 */
export function devAuthorizationCode(): string {
  return `dev-${crypto.randomUUID()}`
}

export function devRedirectUri(): string {
  return getRuntimeConfig().KAKAO_APP_REDIRECT_URI || `${window.location.origin}/kakao-callback`
}
