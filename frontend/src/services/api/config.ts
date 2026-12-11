import { getRuntimeConfig, getServiceHost, type ServiceName } from '@/config/runtime'

export const API_CONFIG = {
  timeout: 10_000,
  headers: {
    Accept: 'application/json',
  },
}

/** 서비스별 API 기본 주소. 호스트가 빈 값이면 같은 출처의 /api 를 부른다 */
export function getServiceBaseUrl(service: ServiceName): string {
  return `${getServiceHost(service)}${getRuntimeConfig().API_GROUP}`
}
