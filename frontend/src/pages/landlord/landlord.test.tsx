import { describe, expect, it, vi, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderAt } from '@/test/render'
import LinkPage from './LinkPage'
import BlockedNotice from './BlockedNotice'
import { answeredCount, currentResponse, previousResponses, respondableSpaces } from '@/lib/responses'
import { deliveryService } from '@/services/api/deliveryService'
import { externalNavigation } from '@/lib/navigation'

vi.mock('@/services/api/deliveryService', () => ({
  deliveryService: {
    openShareLink: vi.fn(),
    startLandlordLogin: vi.fn(),
    recordLoginEvent: vi.fn(),
    viewSharedRecord: vi.fn(),
  },
}))

const token = 'k7QmX2pa9LwV4tRz8nBc1yHd6sJf3uEq'
const fixtureLanding = {
  senderLabel: '새로 입주한 분이 보냈어요',
  maskedAddress: '서울시 관악구 봉천로 123 ***동 ***호',
  meaningNotice: '의미 안내 줄',
  bindingNotice: '계정 안내 줄',
  landlordNotice: '기록 안내 줄',
  loginGuide: '로그인 안내 줄',
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(deliveryService.openShareLink).mockResolvedValue(fixtureLanding as never)
})

describe('L-01 링크 첫 화면', () => {
  it('로그인 전에는 서버가 준 안내 줄만 보이고 사진은 없다', async () => {
    renderAt(<LinkPage />, { path: `/l/${token}`, route: '/l/:linkToken' })
    expect(await screen.findByText('의미 안내 줄')).toBeInTheDocument()
    expect(screen.getByText(fixtureLanding.maskedAddress)).toBeInTheDocument()
    expect(document.querySelectorAll('img')).toHaveLength(0)
    expect(screen.getByRole('button', { name: /카카오로 로그인/ })).toBeInTheDocument()
  })

  it('카카오 로그인 버튼을 누르면 서버가 준 주소로 이동한다', async () => {
    vi.mocked(deliveryService.startLandlordLogin).mockResolvedValue({ authorizeUrl: 'https://kauth.example.com/authorize' } as never)
    const go = vi.spyOn(externalNavigation, 'go').mockImplementation(() => undefined)
    renderAt(<LinkPage />, { path: `/l/${token}`, route: '/l/:linkToken' })
    await userEvent.click(await screen.findByRole('button', { name: /카카오로 로그인/ }))
    await waitFor(() => expect(go).toHaveBeenCalledWith('https://kauth.example.com/authorize'))
  })

  it('형식이 틀린 링크는 서버를 부르지 않고 열 수 없음을 보여 준다', () => {
    renderAt(<LinkPage />, { path: '/l/abc', route: '/l/:linkToken' })
    expect(screen.getByRole('heading', { name: '열 수 없는 링크예요' })).toBeInTheDocument()
    expect(deliveryService.openShareLink).not.toHaveBeenCalled()
  })

  it('login=fail 로 돌아오면 실패 안내와 실패 기록을 한 번 남긴다', async () => {
    vi.mocked(deliveryService.recordLoginEvent).mockResolvedValue(undefined as never)
    renderAt(<LinkPage />, { path: `/l/${token}?login=fail`, route: '/l/:linkToken' })
    expect(await screen.findByText('로그인하지 못했어요. 다시 시도해 주세요')).toBeInTheDocument()
    await waitFor(() => expect(deliveryService.recordLoginEvent).toHaveBeenCalledTimes(1))
  })

  it('login=ok 에서 다른 계정이면 L-02 를 보여 준다', async () => {
    vi.mocked(deliveryService.viewSharedRecord).mockRejectedValue({
      isAxiosError: true,
      response: { status: 403, data: { code: 'LINK_BOUND_TO_OTHER_ACCOUNT', message: 'x' } },
    })
    renderAt(<LinkPage />, { path: `/l/${token}?login=ok`, route: '/l/:linkToken' })
    expect(await screen.findByRole('heading', { name: /다른 카카오 계정/ })).toBeInTheDocument()
  })
})

describe('L-02 열 수 없음', () => {
  it('집 안 사진과 주소는 나오지 않는다', () => {
    renderAt(<BlockedNotice kind="unavailable" />)
    expect(document.querySelectorAll('img')).toHaveLength(0)
    expect(screen.queryByText(/동|호수/)).toBeNull()
  })
})

describe('응답 줄 계산', () => {
  const line = (id: string, scope: 'ALL' | 'ITEM', respondedAt: string, spaceCode = 'ENTRANCE') =>
    ({ responseId: id, kind: 'ACKNOWLEDGED', target: { scope, section: 'FIRST', spaceCode }, respondedAt }) as never
  const lines = [line('a', 'ITEM', '2026-12-09T10:00:00+09:00'), line('b', 'ALL', '2026-12-09T12:00:00+09:00')]

  it('가장 나중 줄이 지금 응답, 나머지가 이전', () => {
    expect((currentResponse(lines, 'ENTRANCE') as { responseId: string }).responseId).toBe('b')
    expect(previousResponses(lines, 'ENTRANCE')).toHaveLength(1)
  })
  it('해당 없음 공간은 응답 대상에서 빠진다', () => {
    const spaces = [
      { spaceCode: 'ENTRANCE', status: 'OK', photos: [] },
      { spaceCode: 'KITCHEN', status: 'NOT_APPLICABLE', photos: [] },
    ] as never
    expect(respondableSpaces(spaces)).toHaveLength(1)
    expect(answeredCount(respondableSpaces(spaces), lines)).toBe(1)
  })
})
