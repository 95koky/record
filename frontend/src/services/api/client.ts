import axios, { type AxiosInstance } from 'axios'
import type { ServiceName } from '@/config/runtime'
import { useAuthStore } from '@/store'
import { API_CONFIG, getServiceBaseUrl } from './config'

const IS_LANDLORD = import.meta.env.VITE_TARGET === 'landlord'

function createApiClient(service: ServiceName): AxiosInstance {
  const client = axios.create({
    ...API_CONFIG,
    baseURL: getServiceBaseUrl(service),
    // 임대인 웹은 bj_session 쿠키, 임차인 앱은 Bearer 토큰(부록 B-1)
    withCredentials: IS_LANDLORD,
  })

  client.interceptors.request.use((config) => {
    if (!IS_LANDLORD) {
      const token = useAuthStore.getState().token
      if (token) config.headers.Authorization = `Bearer ${token}`
    }
    return config
  })

  client.interceptors.response.use(
    (response) => response,
    (error: unknown) => {
      // 로그인 만료. 화면 이동은 라우터의 인증 가드가 맡는다
      if (!IS_LANDLORD && axios.isAxiosError(error) && error.response?.status === 401) {
        useAuthStore.getState().clearAuth()
      }
      return Promise.reject(error)
    },
  )

  return client
}

/** 기록 서비스(회원·집·촬영·확정·추가·퇴거·비교) */
export const recordClient = createApiClient('record')
/** 전달확인 서비스(공유 링크·보냄 기록·임대인 열람·응답·상태) */
export const deliveryClient = createApiClient('delivery')
