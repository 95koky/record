import { describe, expect, it, vi, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderAt } from '@/test/render'
import StatusPage, { stageText } from './StatusPage'
import SharePage from './SharePage'
import { pickCurrentRecord } from '@/hooks/useTenantLate'
import { buildAlertPlan, ALERT_IDS } from '@/lib/notifications'
import { deliveryService } from '@/services/api/deliveryService'
import { recordLateService } from '@/services/api/recordLateService'
import { useAuthStore } from '@/store'
import * as share from '@/lib/share'

vi.mock('@/services/api/deliveryService', () => ({
  deliveryService: { getLandlordStatus: vi.fn(), getOrCreateShareLink: vi.fn(), recordDelivery: vi.fn(), reissueShareLink: vi.fn(), unbindLinkViewer: vi.fn(), getOwnerPreview: vi.fn() },
}))
vi.mock('@/services/api/recordLateService', () => ({
  recordLateService: { getMyRecords: vi.fn() },
}))
vi.mock('@/lib/share', () => ({ shareText: vi.fn() }))

const fixtureRecord = {
  recordId: 'r1', address: '서울시 관악구 봉천로 123', addressDetail: '101동 302호', moveInDate: '2026-12-08', moveOutDate: '2028-12-07',
  moveInConfirmedAt: '2026-12-08T15:10:00+09:00', moveOutConfirmedAt: null, additionOpen: true, additionDeadline: '2026-12-15T00:00:00+09:00', spaces: [],
}
const fixtureStatus = (over: object) => ({ recordId: 'r1', stage: 'NOT_SENT', stageDayN: 0, responses: [], otherAccountAttempts: [], canFixLink: true, ...over })

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ isAuthenticated: true, token: 'fixture' })
  vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [fixtureRecord] } as never)
})

describe('순수 계산', () => {
  it('확정한 기록 중 가장 최근 것을 고른다', () => {
    const older = { ...fixtureRecord, recordId: 'old', moveInConfirmedAt: '2025-01-01T00:00:00+09:00' }
    expect(pickCurrentRecord([older, fixtureRecord] as never)?.recordId).toBe('r1')
  })
  it('단계 문구는 6단계를 한 줄로 바꾼다', () => {
    expect(stageText({ stage: 'VIEWED_AWAITING', stageDayN: 2 })).toContain('2일째')
    expect(stageText({ stage: 'VIEWED_NO_RESPONSE', stageDayN: 0 })).toContain('응답 없음')
  })
  it('알림은 앞으로 올 날짜만 예약한다', () => {
    const now = new Date(2026, 11, 20, 12)
    const plan = buildAlertPlan(['2026-12-08', '2026-12-22', '2026-12-30'], '2026-12-25T00:00:00+09:00', now)
    expect(plan.map((p) => p.id)).toEqual([ALERT_IDS.TWO_WEEKS_BEFORE, ALERT_IDS.MOVE_OUT_DAY, ALERT_IDS.ADDITION_LAST_DAY])
    expect(plan.every((p) => p.at.getTime() > now.getTime())).toBe(true)
    expect(plan.some((p) => p.id === ALERT_IDS.MONTH_BEFORE)).toBe(false)
  })
})

describe('T-11 집주인 상태', () => {
  it('안 보냄이면 보내기 버튼만 보인다', async () => {
    vi.mocked(deliveryService.getLandlordStatus).mockResolvedValue(fixtureStatus({}) as never)
    renderAt(<StatusPage />)
    expect(await screen.findByText('아직 안 보냄')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '보내기' })).toBeInTheDocument()
    expect(screen.getByRole('navigation')).toBeInTheDocument()
  })
  it('응답이 이미 있으면 링크 고치기가 막힌다', async () => {
    vi.mocked(deliveryService.getLandlordStatus).mockResolvedValue(
      fixtureStatus({ stage: 'ACKNOWLEDGED', canFixLink: false, lastSentAt: '2026-12-08T15:13:30+09:00', responses: [] }) as never,
    )
    renderAt(<StatusPage />)
    await userEvent.click(await screen.findByRole('button', { name: '링크에 문제가 있나요?' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /집주인이 아닌 사람이 먼저/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /링크를 잘못 보냈어요/ })).toBeDisabled()
  })
})

describe('T-10 보내기', () => {
  it('공유 뒤 보냈어요를 눌러야 보냈다고 남긴다', async () => {
    vi.mocked(deliveryService.getOrCreateShareLink).mockResolvedValue({
      linkUrl: 'https://bangjeung.example.com/l/x', linkCreatedAt: 'x',
      messageDraft: { text: '안녕하세요', defectCount: 0, omittedDefectCount: 0 },
    } as never)
    vi.mocked(share.shareText).mockResolvedValue({ opened: true, copied: false, channel: 'KAKAOTALK' })
    vi.mocked(deliveryService.recordDelivery).mockResolvedValue({} as never)
    renderAt(<SharePage />)
    await userEvent.click(await screen.findByRole('button', { name: '공유하기로 보내기' }))
    expect(deliveryService.recordDelivery).not.toHaveBeenCalled()
    await userEvent.click(await screen.findByRole('button', { name: '보냈어요' }))
    await waitFor(() => expect(deliveryService.recordDelivery).toHaveBeenCalledTimes(1))
    expect(vi.mocked(deliveryService.recordDelivery).mock.calls[0]?.[1]).toMatchObject({ channel: 'KAKAOTALK', round: 'FIRST' })
  })
  it('나중에 보내기는 서버를 부르지 않는다', async () => {
    vi.mocked(deliveryService.getOrCreateShareLink).mockResolvedValue({
      linkUrl: 'https://bangjeung.example.com/l/x', linkCreatedAt: 'x',
      messageDraft: { text: '안녕하세요', defectCount: 0, omittedDefectCount: 0 },
    } as never)
    renderAt(<SharePage />)
    await userEvent.click(await screen.findByRole('button', { name: '나중에 보내기' }))
    expect(deliveryService.recordDelivery).not.toHaveBeenCalled()
  })
})
