import { create } from 'zustand'

interface AuthState {
  isAuthenticated: boolean
  /** 임차인 앱의 서비스 로그인 정보. 기기 보관(Preferences)은 T-01 구현 때 이 스토어 뒤에 붙인다 */
  token: string | null
  setToken: (token: string) => void
  clearAuth: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: false,
  token: null,
  setToken: (token) => set({ isAuthenticated: true, token }),
  clearAuth: () => set({ isAuthenticated: false, token: null }),
}))
