import type { ReactElement } from 'react'
import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'

/** 시험용 화면 그리기. 요청 재시도를 끄고, 주소와 라우트 패턴을 정해 줄 수 있다 */
export function renderAt(ui: ReactElement, options: { path?: string; route?: string; state?: unknown } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: 0 } } })
  const path = options.path ?? '/'
  const route = options.route ?? '*'
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[options.state === undefined ? path : { pathname: path, state: options.state }]}>
        <Routes>
          <Route path={route} element={ui} />
          <Route path="*" element={<p data-testid="elsewhere">다른 화면</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
