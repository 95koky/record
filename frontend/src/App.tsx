import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { RouteObject } from 'react-router'
import AppRouter from '@/router'
import { ToastHost } from '@/components/common'

const queryClient = new QueryClient({
  defaultOptions: {
    // GET 만 자동 재시도(부록 B-1). 쓰기 요청은 화면이 같은 키로 직접 다시 보낸다
    queries: { staleTime: 60_000, retry: 1 },
    mutations: { retry: 0 },
  },
})

export default function App({ routes }: { routes: RouteObject[] }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AppRouter routes={routes} />
      <ToastHost />
    </QueryClientProvider>
  )
}
