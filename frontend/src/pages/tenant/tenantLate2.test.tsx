import { describe, expect, it, vi, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderAt } from '@/test/render'
import MoveOutPage from './MoveOutPage'
import ComparePage from './ComparePage'
import SettingsPage from './SettingsPage'
import ArchivePage from './ArchivePage'
import { recordLateService } from '@/services/api/recordLateService'
import { deliveryService } from '@/services/api/deliveryService'
import { captureService } from '@/services/api/captureService'
import { useAuthStore } from '@/store'

vi.mock('@/services/api/recordLateService', () => ({
  recordLateService: { getMyRecords: vi.fn(), getProgressBoard: vi.fn(), confirmRecord: vi.fn(), getMoveInOutComparison: vi.fn(), changeMoveOutDate: vi.fn(), issueOriginalReadUrl: vi.fn() },
}))
vi.mock('@/services/api/deliveryService', () => ({ deliveryService: { getLandlordStatus: vi.fn() } }))
vi.mock('@/services/api/captureService', () => ({ captureService: { setSpaceStatus: vi.fn() } }))
vi.mock('@/lib/notifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/notifications')>()),
  canScheduleAlerts: () => false,
  isAlertEnabled: async () => false,
}))

const photo = (id: string, phase = 'MOVE_IN') => ({ photoNo: id, phase, shotType: 'WIDE', receivedAt: '2026-12-08T14:00:00+09:00', capturedAt: '2026-12-08T14:00:00+09:00', hashMatch: 'MATCH', lateUpload: false, thumbnail: { photoNo: id, url: 'https://img.invalid/a.jpg', expiresAt: 'x' } })
const fixtureRecord = {
  recordId: 'r1', address: '서울시 관악구 봉천로 123', addressDetail: '101동 302호', moveInDate: '2026-12-08', moveOutDate: '2028-12-07',
  moveInConfirmedAt: '2026-12-08T15:10:00+09:00', moveOutConfirmedAt: null, additionOpen: false,
  spaces: [{ spaceCode: 'ENTRANCE', required: true, status: 'OK', filled: true, photoCount: 1, photos: [photo('p1')] }],
}
const board = (canConfirm: boolean) => ({
  recordId: 'r1', phase: 'MOVE_OUT', requiredFilledCount: canConfirm ? 4 : 1, requiredTotal: 4, missingRequired: canConfirm ? [] : ['ROOM'], canConfirm,
  spaces: [{ spaceCode: 'ENTRANCE', required: true, status: 'OK', filled: true, photoCount: 1, photos: [photo('m1', 'MOVE_OUT')] }, { spaceCode: 'ROOM', required: true, filled: false, photoCount: 0, photos: [] }],
})

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ isAuthenticated: true, token: 'fixture' })
  vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [fixtureRecord] } as never)
  vi.mocked(deliveryService.getLandlordStatus).mockResolvedValue({ recordId: 'r1', stage: 'NOT_SENT', responses: [], otherAccountAttempts: [], canFixLink: true, viewCount: 0 } as never)
})

const moveInPhoto = (id: string, shotType: string, label: string | null = null) => ({ ...photo(id), shotType, label })
const flawedRecord = {
  ...fixtureRecord,
  spaces: [
    { spaceCode: 'ENTRANCE', required: true, status: 'OK', filled: true, photoCount: 1, photos: [moveInPhoto('p1', 'WIDE')] },
    { spaceCode: 'ROOM', required: true, status: 'DEFECT', filled: true, photoCount: 2, photos: [moveInPhoto('p2', 'WIDE'), moveInPhoto('p3', 'CLOSE', 'SCRATCH')] },
  ],
}
const doneBoard = (canConfirm: boolean) => ({
  ...board(canConfirm),
  requiredFilledCount: 2,
  missingRequired: [],
  spaces: [
    { spaceCode: 'ENTRANCE', required: true, status: 'OK', filled: true, photoCount: 1, photos: [photo('m1', 'MOVE_OUT')] },
    { spaceCode: 'ROOM', required: true, status: 'OK', filled: true, photoCount: 1, photos: [photo('m2', 'MOVE_OUT')] },
  ],
})

describe('T-16 퇴거 진행판', () => {
  it('머리 영역에 집 주소·퇴거일·입주 기록 잠금 칩이 나온다', async () => {
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(board(false) as never)
    renderAt(<MoveOutPage />)
    expect(await screen.findByRole('heading', { name: '서울시 관악구 봉천로 123' })).toBeInTheDocument()
    expect(screen.getByText('퇴거 2028년 12월 7일')).toBeInTheDocument()
    expect(screen.getByText('입주 기록은 그대로 잠겨 있어요')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '필수 4곳 중 1곳 완료' })).toBeInTheDocument()
  })
  it('퇴거일이 없으면 날짜 칩을 그리지 않는다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [{ ...fixtureRecord, moveOutDate: null }] } as never)
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(board(false) as never)
    renderAt(<MoveOutPage />)
    await screen.findByText('입주 기록은 그대로 잠겨 있어요')
    expect(screen.queryByText(/^퇴거 \d/)).not.toBeInTheDocument()
  })
  it('안 찍은 곳이 있으면 주 버튼이 다음 찍을 곳이고 확정 버튼은 없다', async () => {
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(board(false) as never)
    renderAt(<MoveOutPage />)
    expect(await screen.findByRole('button', { name: '방 찍기' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /퇴거 기록 확정/ })).not.toBeInTheDocument()
  })
  it('입주 때 흠이 있던 곳이 맨 위로 오고 줄마다 입주 때 상태가 보인다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [flawedRecord] } as never)
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(doneBoard(false) as never)
    renderAt(<MoveOutPage />)
    await screen.findByText('입주 때 긁힘')
    expect(screen.getByText('입주 때 흠 없음')).toBeInTheDocument()
    const rows = screen.getAllByRole('button').filter((button) => /찍음$|아직 안 찍음$/.test(button.getAttribute('aria-label') ?? ''))
    expect(rows[0]).toHaveAttribute('aria-label', expect.stringContaining('방'))
  })
  it('서버 목록에 없는 필수 공간도 줄과 찍기 버튼으로 나온다', async () => {
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue({ ...doneBoard(false), missingRequired: ['KITCHEN'] } as never)
    renderAt(<MoveOutPage />)
    expect(await screen.findByRole('button', { name: '주방 찍기' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '주방 아직 안 찍음' })).toBeInTheDocument()
  })
  it('모두 찍었지만 아직 확정할 수 없으면 확정 버튼이 눌리지 않는다', async () => {
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(doneBoard(false) as never)
    renderAt(<MoveOutPage />)
    expect(await screen.findByRole('button', { name: '퇴거 기록 확정하고 비교 보기' })).toBeDisabled()
  })
  it('다 찍으면 확정 확인창을 거쳐 한 번만 확정한다', async () => {
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(doneBoard(true) as never)
    vi.mocked(recordLateService.confirmRecord).mockResolvedValue({} as never)
    renderAt(<MoveOutPage />)
    await userEvent.click(await screen.findByRole('button', { name: '퇴거 기록 확정하고 비교 보기' }))
    expect(recordLateService.confirmRecord).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: '확정하기' }))
    await waitFor(() => expect(recordLateService.confirmRecord).toHaveBeenCalledTimes(1))
    expect(vi.mocked(recordLateService.confirmRecord).mock.calls[0]?.[1]).toBe('MOVE_OUT')
  })
})

const kitchenRecord = (withMoveInPhoto: boolean, status = withMoveInPhoto ? 'NO_DEFECT' : 'NOT_APPLICABLE') => ({
  ...fixtureRecord,
  spaces: [
    ...fixtureRecord.spaces,
    { spaceCode: 'KITCHEN', required: true, status, filled: true, photoCount: withMoveInPhoto ? 1 : 0, photos: withMoveInPhoto ? [photo('k1')] : [] },
  ],
})
const kitchenBoard = (kitchenFilled: boolean, canConfirm = kitchenFilled) => ({
  ...doneBoard(canConfirm),
  requiredFilledCount: kitchenFilled ? 3 : 2,
  missingRequired: kitchenFilled ? [] : ['KITCHEN'],
  spaces: [
    ...doneBoard(canConfirm).spaces,
    kitchenFilled
      ? { spaceCode: 'KITCHEN', required: true, status: 'NOT_APPLICABLE', filled: true, photoCount: 0, photos: [] }
      : { spaceCode: 'KITCHEN', required: true, status: null, filled: false, photoCount: 0, photos: [] },
  ],
})

describe('퇴거 주방 없음', () => {
  it('입주 때 주방 없음이면 퇴거 진행판에 주방 없음 버튼이 나오고 퇴거 상태로 남긴다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [kitchenRecord(false)] } as never)
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(kitchenBoard(false) as never)
    vi.mocked(captureService.setSpaceStatus).mockResolvedValue({} as never)
    renderAt(<MoveOutPage />)
    expect(await screen.findByText('입주 때 주방 없음')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '주방 찍기' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: '주방 없음' }))
    await waitFor(() => expect(captureService.setSpaceStatus).toHaveBeenCalledWith('r1', 'KITCHEN', { phase: 'MOVE_OUT', status: 'NOT_APPLICABLE' }))
  })
  it('퇴거 주방 없음으로 채우면 칩이 주방 없음이고 확정 버튼이 열린다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [kitchenRecord(false)] } as never)
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(kitchenBoard(true) as never)
    renderAt(<MoveOutPage />)
    expect(await screen.findByRole('button', { name: '퇴거 기록 확정하고 비교 보기' })).toBeEnabled()
    expect(screen.getByText('주방 없음')).toBeInTheDocument()
  })
  it('입주 때 주방을 찍었으면 퇴거 때 주방 없음 버튼을 보여 주지 않는다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [kitchenRecord(true)] } as never)
    vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(kitchenBoard(false) as never)
    renderAt(<MoveOutPage />)
    expect(await screen.findByRole('button', { name: '주방 찍기' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: '주방 없음' })).not.toBeInTheDocument()
    expect(screen.queryByText('입주 때 주방 없음')).not.toBeInTheDocument()
  })
  it('입주·퇴거 모두 주방 없음이면 비교 화면에 주방 탭이 남고 없음으로 보인다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [kitchenRecord(false)] } as never)
    vi.mocked(recordLateService.getMoveInOutComparison).mockResolvedValue({
      recordId: 'r1', additions: [],
      pairs: [{ spaceCode: 'ENTRANCE', shotType: 'WIDE', moveIn: photo('p1'), moveOut: photo('m1', 'MOVE_OUT'), noMoveInRecord: false }],
    } as never)
    renderAt(<ComparePage />, { path: '/compare/KITCHEN', route: '/compare/:space' })
    expect(await screen.findByRole('tab', { name: '주방' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('입주·퇴거 모두 주방 없음')).toBeInTheDocument()
  })
  it('입주 때 주방을 찍었으면 비교 화면에 없는 주방 탭을 만들지 않는다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [kitchenRecord(true)] } as never)
    vi.mocked(recordLateService.getMoveInOutComparison).mockResolvedValue({
      recordId: 'r1', additions: [],
      pairs: [{ spaceCode: 'ENTRANCE', shotType: 'WIDE', moveIn: photo('p1'), moveOut: photo('m1', 'MOVE_OUT'), noMoveInRecord: false }],
    } as never)
    renderAt(<ComparePage />, { path: '/compare/ENTRANCE', route: '/compare/:space' })
    await screen.findByRole('tab', { name: '현관' })
    expect(screen.queryByRole('tab', { name: '주방' })).not.toBeInTheDocument()
  })
})

describe('T-18 비교', () => {
  it('공간 탭의 선택 상태가 표시되고 입주 기록 없음 칩이 나온다', async () => {
    vi.mocked(recordLateService.getMoveInOutComparison).mockResolvedValue({
      recordId: 'r1', additions: [],
      pairs: [{ spaceCode: 'ENTRANCE', shotType: 'WIDE', moveIn: null, moveOut: photo('m1', 'MOVE_OUT'), noMoveInRecord: true }],
    } as never)
    renderAt(<ComparePage />, { path: '/compare/ENTRANCE', route: '/compare/:space' })
    expect(await screen.findByRole('tab', { name: '현관' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('입주 때 기록 없음')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '통상 손모 안내 보기' }))
    expect(screen.getByText('일반적인 예시예요. 실제 판단을 대신하지 않아요.')).toBeInTheDocument()
  })
})

const pairFixture = {
  recordId: 'r1', additions: [],
  pairs: [
    { spaceCode: 'ENTRANCE', shotType: 'WIDE', moveIn: photo('p1'), moveOut: photo('m1', 'MOVE_OUT'), noMoveInRecord: false },
    { spaceCode: 'ROOM', shotType: 'WIDE', moveIn: photo('p2'), moveOut: photo('m2', 'MOVE_OUT'), noMoveInRecord: false },
  ],
}
const line = (kind: string, target: object, text: string | null = null, at = '2026-12-09T20:30:00+09:00') => ({ responseId: `${kind}-${at}`, kind, target, text, respondedAt: at, photoKeys: [], photos: [] })

describe('SP-01 비교 화면의 입주 때 집주인 응답 줄', () => {
  const open = async (space = 'ENTRANCE') => {
    vi.mocked(recordLateService.getMoveInOutComparison).mockResolvedValue(pairFixture as never)
    renderAt(<ComparePage />, { path: `/compare/${space}`, route: '/compare/:space' })
    await screen.findByRole('tab', { name: '현관' })
  }
  it('공간별로 받아 보았어요와 다른 의견을 그 공간 줄에 보여 준다', async () => {
    vi.mocked(deliveryService.getLandlordStatus).mockResolvedValue({
      recordId: 'r1', stage: 'OBJECTED', responses: [
        line('ACKNOWLEDGED', { scope: 'ITEM', spaceCode: 'ENTRANCE' }),
        line('OBJECTION', { scope: 'ITEM', spaceCode: 'ROOM' }, '벽지 얼룩은 원래 있었어요'),
      ], otherAccountAttempts: [], canFixLink: false, viewCount: 1,
    } as never)
    await open('ENTRANCE')
    const row = await screen.findByRole('region', { name: '입주 때 집주인 응답' })
    expect(row).toHaveTextContent('받아 보았어요')
    expect(row).toHaveTextContent('내용에 동의한다는 뜻이 아니에요')
    await userEvent.click(screen.getByRole('tab', { name: '방' }))
    const room = await screen.findByRole('region', { name: '입주 때 집주인 응답' })
    await waitFor(() => expect(room).toHaveTextContent('다른 의견'))
    expect(room).toHaveTextContent('벽지 얼룩은 원래 있었어요')
  })
  it('아직 보내지 않았으면 그렇게 알리고 응답 없음 칩을 보여 준다', async () => {
    await open()
    const row = await screen.findByRole('region', { name: '입주 때 집주인 응답' })
    expect(row).toHaveTextContent('집주인에게 아직 보내지 않았어요')
    expect(row).toHaveTextContent('응답 없음')
  })
  it('상태를 못 불러와도 비교 화면은 열리고 그 줄에만 안내와 다시 불러오기가 나온다', async () => {
    vi.mocked(deliveryService.getLandlordStatus).mockRejectedValue(new Error('network'))
    await open()
    const row = await screen.findByRole('region', { name: '입주 때 집주인 응답' })
    await waitFor(() => expect(row).toHaveTextContent('집주인 응답은 지금 불러오지 못했어요'))
    expect(screen.getByRole('tab', { name: '현관' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: '통상 손모 안내 보기' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다시 불러오기' })).toBeInTheDocument()
  })
})

describe('SP-04 모아 보기 빈 화면', () => {
  it('기록이 없으면 다음 행동 단추가 있다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [] } as never)
    renderAt(<ArchivePage />)
    expect(await screen.findByText('아직 모아 볼 기록이 없어요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '입주 기록으로 가기' })).toBeInTheDocument()
  })
  it('SP2-04 평소 상태라 경고 모양이 아니고 제목 줄과, 목적지에 맞는 뒤로가기 이름(PO-10)이 있다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [] } as never)
    const { container } = renderAt(<ArchivePage />)
    await screen.findByText('아직 모아 볼 기록이 없어요')
    expect(container.querySelector('.bj-note-warn')).toBeNull()
    expect(screen.getByText('기록 모아 보기')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '상태 화면으로 돌아가기' })).toBeInTheDocument()
  })
})

describe('T-14 설정', () => {
  it('퇴거 예정일을 입주일 이전으로 바꾸면 서버를 부르지 않고 알린다', async () => {
    renderAt(<SettingsPage />)
    await userEvent.click(await screen.findByRole('button', { name: /퇴거 예정일/ }))
    const input = await screen.findByLabelText('퇴거 예정일')
    await userEvent.clear(input)
    await userEvent.type(input, '2026-01-01')
    await userEvent.click(screen.getByRole('button', { name: '저장하기' }))
    expect(await screen.findByText('퇴거 예정일은 입주일보다 뒤여야 해요')).toBeInTheDocument()
    expect(recordLateService.changeMoveOutDate).not.toHaveBeenCalled()
  })
  it('앱이 아니면 알림 스위치를 켤 수 없고 탈퇴는 확인창에서 멈춘다', async () => {
    renderAt(<SettingsPage />)
    await waitFor(() => expect(screen.getByRole('switch', { name: '퇴거 알림' })).toBeDisabled())
    await userEvent.click(screen.getByRole('button', { name: '탈퇴하고 기록 지우기' }))
    expect(screen.getByRole('button', { name: '탈퇴하기' })).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: /되살릴 수 없다는 것을 알아요/ }))
    expect(screen.getByRole('button', { name: '탈퇴하기' })).toBeEnabled()
  })
})

describe('T-12 모아 보기', () => {
  it('사진은 공간별로 묶이고 누르면 크게 보는 창이 열린다', async () => {
    vi.mocked(recordLateService.issueOriginalReadUrl).mockResolvedValue({ photoNo: 'p1', url: 'https://img.invalid/o.jpg', expiresAt: 'x' } as never)
    renderAt(<ArchivePage />)
    expect(await screen.findByRole('region', { name: '현관' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '현관 전체 사진 크게 보기' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })
  it('방금 남긴 추가 기록에는 방금 남김 표식이 붙고, 다시 열면 붙지 않는다', async () => {
    const added = { ...photo('add1', 'ADDITION'), receivedAt: '2026-12-09T10:00:00+09:00' }
    const withAddition = { ...fixtureRecord, spaces: [{ ...fixtureRecord.spaces[0]!, photos: [photo('p1'), added] }] }
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [withAddition] } as never)
    const view = renderAt(<ArchivePage />, { path: '/archive', route: '/archive', state: { freshPhotoNos: ['add1'] } })
    expect(await screen.findByText(/방금 남김 · 입주 2일째/)).toBeInTheDocument()
    view.unmount()
    renderAt(<ArchivePage />)
    expect(await screen.findByText('입주 2일째')).toBeInTheDocument()
    expect(screen.queryByText(/방금 남김/)).not.toBeInTheDocument()
  })
})
