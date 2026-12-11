/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 빌드 진입점: tenant(임차인 앱) 또는 landlord(임대인 웹). vite.config.ts 가 채움 */
  readonly VITE_TARGET: 'tenant' | 'landlord'
  /** runtime-env.js 에 서버 주소가 없을 때만 쓰는 보조값 */
  readonly VITE_API_BASE_URL?: string
}
