import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import TenantIndex from './Index'
import PreviewPage from './PreviewPage'
import SettingsPage from './SettingsPage'
import BoardPage from './BoardPage'
import SharePage from './SharePage'
import LandlordLayout from '@/layouts/LandlordLayout'
import { useDraftStore } from '@/store/draftStore'
import userEvent from '@testing-library/user-event'
import { startDestination } from '@/features/auth/startDestination'
import { recordLateService } from '@/services/api/recordLateService'
import { deliveryService } from '@/services/api/deliveryService'
import { useAuthStore, useUiStore } from '@/store'

vi.mock('@/services/api/recordLateService', () => ({ recordLateService: { getMyRecords: vi.fn() } }))
vi.mock('@/services/api/deliveryService', () => ({ deliveryService: { getOwnerPreview: vi.fn(), getOrCreateShareLink: vi.fn() } }))

const draft = { recordId: 'd1', address: '서울', addressDetail: '1동', moveInDate: '2026-12-08', spaces: [] }
const confirmed = { ...draft, recordId: 'c1', moveInConfirmedAt: '2026-12-08T15:10:00+09:00' }

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname}</output>
}

function mountStart() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<TenantIndex />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.getState().clearAuth()
})

describe('앱 시작 주소 /', () => {
  it('개발용 화면 목록을 보여 주지 않는다. 로그인이 없으면 시작 화면으로 간다', async () => {
    mountStart()
    expect((await screen.findByTestId('where')).textContent).toBe('/welcome')
    expect(screen.queryByText(/개발용/)).toBeNull()
  })

  it('로그인이 있고 확정 전 기록이 있으면 진행판으로 간다', async () => {
    useAuthStore.setState({ isAuthenticated: true, token: 't' })
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [draft] } as never)
    mountStart()
    expect((await screen.findByTestId('where')).textContent).toBe('/record')
  })

  it('확정한 기록이 있으면 모아 보기로, 기록이 없으면 집 정보로 간다', async () => {
    useAuthStore.setState({ isAuthenticated: true, token: 't' })
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [confirmed] } as never)
    mountStart()
    expect((await screen.findByTestId('where')).textContent).toBe('/archive')
    expect(startDestination([])).toBe('/house')
  })

  it('목록을 못 불러오면 안내와 다시 시도를 보여 준다', async () => {
    useAuthStore.setState({ isAuthenticated: true, token: 't' })
    vi.mocked(recordLateService.getMyRecords).mockRejectedValue(new Error('network'))
    mountStart()
    expect(await screen.findByRole('button', { name: '다시 시도' })).toBeInTheDocument()
  })
})

describe('집주인 화면으로 보기(BR-04)', () => {
  it('기록 목록을 못 불러와도 불러오는 중에 멈추지 않고 안내한다', async () => {
    useAuthStore.setState({ isAuthenticated: true, token: 't' })
    vi.mocked(recordLateService.getMyRecords).mockRejectedValue(new Error('network'))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <PreviewPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(deliveryService.getOwnerPreview).not.toHaveBeenCalled()
  })
})

describe('설정의 입주 정보 줄(BR-07)', () => {
  it('고칠 수 없는 줄은 눌리는 단추가 아니고 화살표가 없다', async () => {
    useAuthStore.setState({ isAuthenticated: true, token: 't' })
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [confirmed] } as never)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SettingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await screen.findByText(/고칠 수 없음/)
    expect(screen.queryByRole('button', { name: /입주한 집/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^입주일/ })).toBeNull()
    expect(screen.getByRole('button', { name: /퇴거 예정일/ })).toBeInTheDocument()
  })
})

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('확정 계정과 기록 없는 계정의 직접 열기(BR-11)', () => {
  it('확정한 계정이 /record 를 열면 "시작한 기록이 없어요" 대신 확정 안내와 모아 보기 단추를 보여 준다', async () => {
    useAuthStore.setState({ isAuthenticated: true, token: 't' })
    useDraftStore.getState().reset()
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [confirmed] } as never)
    wrap(<BoardPage />)
    expect(await screen.findByText(/이미 확정했어요/)).toBeInTheDocument()
    expect(screen.queryByText(/아직 시작한 입주 기록이 없어요/)).toBeNull()
    expect(screen.getByRole('button', { name: '기록 모아 보기' })).toBeInTheDocument()
    // SP-02: 제목 줄, 뒤로 가기, 아래 탭이 있어 갇힌 화면처럼 보이지 않는다
    expect(screen.getByRole('heading', { name: '입주 기록' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '뒤로' })).toBeInTheDocument()
    expect(screen.getByRole('navigation')).toBeInTheDocument()
  })

  it('기록이 없는 계정의 /share 는 본문이 비지 않고 안내와 이동 단추가 있다', async () => {
    useAuthStore.setState({ isAuthenticated: true, token: 't' })
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [] } as never)
    wrap(<SharePage />)
    expect(await screen.findByText(/보낼 입주 기록이 없어요/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '입주 기록으로 가기' })).toBeInTheDocument()
    // SP-03: 눌리지 않는 보내기 단추와 "나중에 보내기"는 두지 않는다
    expect(screen.queryByRole('button', { name: '공유하기로 보내기' })).toBeNull()
    expect(screen.queryByRole('button', { name: '나중에 보내기' })).toBeNull()
  })
})

describe('임대인 푸터 문의하기(BR-06)', () => {
  it('방침 옆에 문의하기가 있고, 누르면 준비 중 안내가 뜬다', async () => {
    wrap(
      <Routes>
        <Route element={<LandlordLayout />}>
          <Route path="*" element={<p>본문</p>} />
        </Route>
      </Routes>,
    )
    expect(screen.getByRole('button', { name: '개인정보 처리방침' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '문의하기' }))
    expect(useUiStore.getState().toast?.text).toBe('문의 창구를 준비하고 있어요')
  })
})
