import { describe, expect, it, vi, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import RespondPage from './RespondPage'
import RecordPage from './RecordPage'
import DonePage from './DonePage'
import LinkPage from './LinkPage'
import { deliveryService } from '@/services/api/deliveryService'

vi.mock('@/services/api/deliveryService', () => ({
  deliveryService: {
    openShareLink: vi.fn(),
    startLandlordLogin: vi.fn(),
    recordLoginEvent: vi.fn(),
    viewSharedRecord: vi.fn(),
    submitLandlordResponse: vi.fn(),
    uploadObjectionPhoto: vi.fn(),
  },
}))

const token = 'k7QmX2pa9LwV4tRz8nBc1yHd6sJf3uEq'
const space = (spaceCode: string, status = 'OK') => ({ spaceCode, status, photos: [] })
const fixtureView = (myResponses: unknown[] = []) => ({
  mode: 'LANDLORD',
  respondEnabled: true,
  address: '서울시 관악구 봉천로 123 101동 302호',
  moveInDate: '2026-12-08',
  moveInConfirmedAt: '2026-12-08T15:10:00+09:00',
  firstRecord: [space('ENTRANCE'), space('ROOM'), space('KITCHEN'), space('BATHROOM')],
  additions: [],
  myResponses,
})
const fixtureLine = { responseId: 'x', kind: 'ACKNOWLEDGED', target: { scope: 'ITEM', section: 'FIRST', spaceCode: 'ENTRANCE' }, respondedAt: '2026-12-09T10:00:00+09:00', replayed: false }

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="loc">{location.pathname + location.search}</output>
}

function mount(ui: React.ReactElement, path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/l/:linkToken/*" element={<>{ui}<LocationProbe /></>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(deliveryService.viewSharedRecord).mockResolvedValue(fixtureView() as never)
})

describe('L-01 주소 정리(NFR-10)', () => {
  it('login 값은 읽은 뒤 주소에서 사라진다', async () => {
    vi.mocked(deliveryService.openShareLink).mockResolvedValue({ senderLabel: 'a', maskedAddress: 'b', meaningNotice: 'c', bindingNotice: 'd', landlordNotice: 'e', loginGuide: 'f' } as never)
    mount(<LinkPage />, `/l/${token}?login=fail`)
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe(`/l/${token}`))
  })
})

describe('L-01 6줄 순서', () => {
  it('뜻·확인 버튼·계정 묶임·로그인 기준 순서로 눈·확인·자물쇠·정보 아이콘과 함께 그린다', async () => {
    vi.mocked(deliveryService.openShareLink).mockResolvedValue({ senderLabel: '보냄', maskedAddress: '서울 ***동 ***호', meaningNotice: '뜻줄', bindingNotice: '묶임줄', landlordNotice: '확인줄', loginGuide: '기준줄' } as never)
    mount(<LinkPage />, `/l/${token}`)
    await screen.findByText('뜻줄')
    const lines = screen.getAllByRole('listitem').map((item) => item.textContent)
    expect(lines).toEqual(['뜻줄', '확인줄', '묶임줄', '기준줄'])
    expect(screen.getByText('동·호수는 가려져 있어요')).toBeInTheDocument()
  })
})

describe('L-03 기록 보기', () => {
  it('필수 4곳 중 응답 수를 알리고 응답 화면으로 이어진다', async () => {
    vi.mocked(deliveryService.viewSharedRecord).mockResolvedValue(fixtureView([fixtureLine]) as never)
    mount(<RecordPage />, `/l/${token}/record`)
    expect(await screen.findByText('필수 4곳 중 1곳 응답함')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '확인 남기러 가기' })).toBeInTheDocument()
  })
})

describe('SP2-01 흠 건수 기준(흠 있음으로 표시한 공간의 가까이 사진 수)', () => {
  const photo = (photoNo: string, shotType: 'WIDE' | 'CLOSE', label: string | null = null) => ({
    photoNo,
    shotType,
    label,
    text: null,
    receivedAt: '2026-12-08T15:00:00+09:00',
    thumbnail: { url: 'https://example.test/t.jpg' },
  })
  const flawView = () => ({
    ...fixtureView(),
    firstRecord: [
      // 흠 없음인데 가까이 사진이 남은 현관: 흠으로 세지 않고 이름표도 숨김
      { spaceCode: 'ENTRANCE', status: 'NO_DEFECT', photos: [photo('a', 'WIDE'), photo('b', 'CLOSE', 'SCRATCH')] },
      { spaceCode: 'ROOM', status: 'DEFECT', photos: [photo('c', 'WIDE'), photo('d', 'CLOSE', 'STAIN'), photo('e', 'CLOSE', 'MOLD')] },
      { spaceCode: 'KITCHEN', status: 'NO_DEFECT', photos: [photo('f', 'WIDE')] },
      { spaceCode: 'BATHROOM', status: 'DEFECT', photos: [photo('g', 'WIDE')] },
    ],
  })

  it('기록 보기: 흠 없음 공간은 "흠 없음", 흠 있음 공간은 가까이 사진 수, 가까이 사진 없는 흠 있음은 1건', async () => {
    vi.mocked(deliveryService.viewSharedRecord).mockResolvedValue(flawView() as never)
    mount(<RecordPage />, `/l/${token}/record`)
    const entrance = await screen.findByRole('region', { name: '현관' })
    expect(entrance).toHaveTextContent('흠 없음')
    expect(entrance).not.toHaveTextContent('흠 1건')
    expect(entrance).not.toHaveTextContent('긁힘')
    expect(screen.getByRole('region', { name: '방(거실 포함)' })).toHaveTextContent('흠 2건')
    expect(screen.getByRole('region', { name: '욕실' })).toHaveTextContent('흠 1건')
  })

  it('응답 화면 줄: 흠 없음 공간의 가까이 사진 이름표는 나오지 않는다', async () => {
    vi.mocked(deliveryService.viewSharedRecord).mockResolvedValue(flawView() as never)
    mount(<RespondPage />, `/l/${token}/respond`)
    const entrance = await screen.findByRole('region', { name: '현관' })
    expect(entrance).toHaveTextContent('흠 없음')
    expect(entrance).not.toHaveTextContent('긁힘')
    expect(screen.getByRole('region', { name: '방(거실 포함)' })).toHaveTextContent('얼룩, 곰팡이')
  })
})

describe('L-04 응답 남기기', () => {
  it('실패 뒤 다시 눌러도 같은 요청 키로 보낸다', async () => {
    vi.mocked(deliveryService.submitLandlordResponse)
      .mockRejectedValueOnce({ isAxiosError: true, message: 'x' })
      .mockResolvedValueOnce(fixtureLine as never)
    mount(<RespondPage />, `/l/${token}/respond`)
    const button = await screen.findByRole('button', { name: '현관 받아 보았어요' })
    await userEvent.click(button)
    await waitFor(() => expect(deliveryService.submitLandlordResponse).toHaveBeenCalledTimes(1))
    await userEvent.click(await screen.findByRole('button', { name: '현관 받아 보았어요' }))
    await waitFor(() => expect(deliveryService.submitLandlordResponse).toHaveBeenCalledTimes(2))
    const calls = vi.mocked(deliveryService.submitLandlordResponse).mock.calls
    expect(calls[0]?.[2]).toBe(calls[1]?.[2])
  })

  it('남은 곳 모두 받아 보았어요는 아직 응답 없는 공간마다 항목(ITEM) 응답으로 보낸다(ALL 아님)', async () => {
    vi.mocked(deliveryService.submitLandlordResponse).mockResolvedValue(fixtureLine as never)
    mount(<RespondPage />, `/l/${token}/respond`)
    await userEvent.click(await screen.findByRole('button', { name: /모두 받아 보았어요/ }))
    await waitFor(() => expect(deliveryService.submitLandlordResponse).toHaveBeenCalled())
    const bodies = vi.mocked(deliveryService.submitLandlordResponse).mock.calls.map((call) => call[1])
    expect(bodies.length).toBeGreaterThan(0)
    for (const body of bodies) {
      expect(body).toMatchObject({ kind: 'ACKNOWLEDGED', target: { scope: 'ITEM', section: 'FIRST' } })
    }
    const spaces = bodies.map((body) => body.target.spaceCode)
    expect(new Set(spaces).size).toBe(spaces.length)
  })

  it('먼저 다른 의견을 남긴 공간은 건드리지 않고 나머지만 보낸다', async () => {
    const objection = { ...fixtureLine, responseId: 'o', kind: 'OBJECTION', text: '곰팡이' }
    vi.mocked(deliveryService.viewSharedRecord).mockResolvedValue(fixtureView([objection]) as never)
    vi.mocked(deliveryService.submitLandlordResponse).mockResolvedValue(fixtureLine as never)
    mount(<RespondPage />, `/l/${token}/respond`)
    await userEvent.click(await screen.findByRole('button', { name: /남은 3곳 모두 받아 보았어요/ }))
    await waitFor(() => expect(deliveryService.submitLandlordResponse).toHaveBeenCalledTimes(3))
    const spaces = vi.mocked(deliveryService.submitLandlordResponse).mock.calls.map((call) => call[1].target.spaceCode)
    expect(spaces).not.toContain('ENTRANCE')
  })

  it('다른 의견은 글 300자까지, 입력칸에 글자 수 제한이 걸린다', async () => {
    mount(<RespondPage />, `/l/${token}/respond`)
    await userEvent.click(await screen.findByRole('button', { name: '현관 다른 의견 남기기' }))
    const box = await screen.findByRole('textbox')
    expect(box).toHaveAttribute('maxlength', '300')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('L-05 남긴 응답', () => {
  it('바꾼 응답은 이전 줄이 함께 보이고 지울 수 없다고 알린다', async () => {
    const older = { ...fixtureLine, responseId: 'o', respondedAt: '2026-12-09T09:00:00+09:00' }
    const newer = { ...fixtureLine, responseId: 'n', kind: 'OBJECTION', text: '모서리가 원래 깨져 있었어요', respondedAt: '2026-12-09T11:00:00+09:00' }
    vi.mocked(deliveryService.viewSharedRecord).mockResolvedValue(fixtureView([older, newer]) as never)
    mount(<DonePage />, `/l/${token}/done`)
    expect(await screen.findByText(/모서리가 원래 깨져/)).toBeInTheDocument()
    expect(screen.getByText(/^이전:/)).toBeInTheDocument()
    expect(screen.getByText(/지울 수 없어요/)).toBeInTheDocument()
  })
})
