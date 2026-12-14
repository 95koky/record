/** tools/generate-runtime-env.sh 가 만든 public/runtime-env.js 의 window.__runtime_config__ 를 읽는다 */
export interface RuntimeConfig {
  APP_ENV: string
  API_GROUP: string
  API_MODE: string
  RECORD_HOST: string
  DELIVERY_HOST: string
  KAKAO_CLIENT_ID: string
  KAKAO_APP_REDIRECT_URI: string
  /** 문의 창구(공개 이메일 주소나 채널 주소). 비우면 "준비하고 있어요" 안내를 보여 준다 */
  INQUIRY_CONTACT: string
}

declare global {
  interface Window {
    __runtime_config__?: Partial<RuntimeConfig>
  }
}

// runtime-env.js 가 없을 때의 값. 호스트가 빈 값이면 같은 출처(개발 프록시·배포 앞단)로 부른다
const FALLBACK: RuntimeConfig = {
  APP_ENV: 'development',
  API_GROUP: '/api',
  API_MODE: 'server',
  RECORD_HOST: '',
  DELIVERY_HOST: '',
  KAKAO_CLIENT_ID: '',
  KAKAO_APP_REDIRECT_URI: '',
  INQUIRY_CONTACT: '',
}

export function getRuntimeConfig(): RuntimeConfig {
  return { ...FALLBACK, ...window.__runtime_config__ }
}

export type ServiceName = 'record' | 'delivery'

export function getServiceHost(service: ServiceName): string {
  const config = getRuntimeConfig()
  const key = service === 'record' ? 'RECORD_HOST' : 'DELIVERY_HOST'
  return config[key] || (import.meta.env.VITE_API_BASE_URL ?? '')
}
