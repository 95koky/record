import { create } from 'zustand'

export interface ToastMessage {
  id: number
  text: string
}

interface UiState {
  isLoading: boolean
  toast: ToastMessage | null
  setLoading: (loading: boolean) => void
  showToast: (text: string) => void
  clearToast: () => void
}

let toastSeq = 0

export const useUiStore = create<UiState>((set) => ({
  isLoading: false,
  toast: null,
  setLoading: (isLoading) => set({ isLoading }),
  showToast: (text) => set({ toast: { id: ++toastSeq, text } }),
  clearToast: () => set({ toast: null }),
}))
