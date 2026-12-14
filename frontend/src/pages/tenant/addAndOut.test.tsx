import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { renderAt } from '@/test/render'
import AddPage from './AddPage'
import OutShootPage from './OutShootPage'
import { recordLateService } from '@/services/api/recordLateService'
import { captureService } from '@/services/api/captureService'
import { useAuthStore } from '@/store'

vi.mock('@/services/api/recordLateService', () => ({
  recordLateService: { getMyRecords: vi.fn(), getProgressBoard: vi.fn(), issueOriginalReadUrl: vi.fn(), registerAddition: vi.fn() },
}))
vi.mock('@/services/api/captureService', () => ({
  captureService: { uploadPhoto: vi.fn(), setSpaceStatus: vi.fn(), deleteDraftPhoto: vi.fn() },
}))
const shoot = vi.hoisted(() => vi.fn())
vi.mock('@/features/photo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/photo')>()
  return {
    ...actual,
    captureAndProcess: shoot,
    createCameraSession: () => ({
      port: { kind: 'native', capture: async () => ({ blob: new Blob() }) },
      needsPreview: false,
      attach: async () => undefined,
      release: () => undefined,
    }),
  }
})

const thumb = (id: string) => ({ photoNo: id, url: 'https://img.invalid/a.jpg', expiresAt: 'x' })
const view = (id: string, shotType: 'WIDE' | 'CLOSE', phase = 'MOVE_IN', label?: string) => ({
  photoNo: id, phase, shotType, label: label ?? null, text: null, receivedAt: '2026-12-08T14:00:00+09:00', hashMatch: 'MATCH', lateUpload: false, thumbnail: thumb(id),
})
const record = (over: Record<string, unknown> = {}) => ({
  recordId: 'r1', address: '서울시 관악구', addressDetail: '101동', moveInDate: '2026-12-08', moveOutDate: null,
  moveInConfirmedAt: '2026-12-08T15:10:00+09:00', moveOutConfirmedAt: null, additionOpen: true, additionDeadline: '2026-12-16T00:00:00+09:00',
  spaces: [
    { spaceCode: 'BATHROOM', required: true, filled: true, photoCount: 2, status: 'DEFECT', photos: [view('in-w', 'WIDE'), view('in-c', 'CLOSE', 'MOVE_IN', 'MOLD')] },
    { spaceCode: 'ROOM', required: true, filled: true, photoCount: 1, status: 'NO_DEFECT', photos: [view('room-w', 'WIDE')] },
  ],
  ...over,
})
const uploaded = { photoNo: 'x', hashMatch: 'MATCH', receivedAt: '2026-12-09T10:00:00+09:00' }
const emptyBoard = { recordId: 'r1', phase: 'MOVE_OUT', requiredFilledCount: 0, requiredTotal: 4, missingRequired: [], canConfirm: false, spaces: [] }

function apiError(status: number, code: string) {
  const config = { headers: {} } as InternalAxiosRequestConfig
  return new AxiosError('fail', String(status), config, null, {
    status, statusText: '', headers: {}, config, data: { code, message: '서버 문장', traceId: 't' },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ isAuthenticated: true, token: 'fixture' })
  URL.createObjectURL = vi.fn(() => 'blob:test')
  URL.revokeObjectURL = vi.fn()
  shoot.mockResolvedValue({ blob: new Blob(['x']), clientHash: 'h'.repeat(64), width: 1, height: 1, byteLength: 1 })
  vi.mocked(captureService.uploadPhoto).mockResolvedValue(uploaded as never)
  vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [record()] } as never)
  vi.mocked(recordLateService.getProgressBoard).mockResolvedValue(emptyBoard as never)
  vi.mocked(recordLateService.issueOriginalReadUrl).mockResolvedValue({ photoNo: 'in-w', url: 'https://img.invalid/o.jpg', expiresAt: 'x' } as never)
})

describe('T-13 추가 기록', () => {
  it('입주 기록을 확정하지 않았으면 먼저 확정하라고 알린다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [record({ moveInConfirmedAt: null })] } as never)
    renderAt(<AddPage />, { path: '/archive/add', route: '/archive/add' })
    expect(await screen.findByText('입주 기록을 먼저 확정해 주세요')).toBeInTheDocument()
  })

  it('기간이 끝났으면 끝났다고 알리고 수리 요청은 계속 할 수 있다고 안내한다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({ records: [record({ additionOpen: false })] } as never)
    renderAt(<AddPage />, { path: '/archive/add', route: '/archive/add' })
    expect(await screen.findByText('추가 기록 기간이 끝났어요')).toBeInTheDocument()
    expect(screen.getByText('7일이 지나도 집주인에게 수리를 요청할 수 있어요.')).toBeInTheDocument()
  })

  it('공간을 고르기 전에는 찍을 수 없고, 올라간 뒤에만 남기기가 열리며, 같은 요청 키로 등록한다', async () => {
    vi.mocked(recordLateService.registerAddition).mockResolvedValue({ additionId: 'a', recordId: 'r1', dayN: 3, registeredAt: 'x', lockedPhotoNos: ['p'], replayed: false } as never)
    renderAt(<AddPage />, { path: '/archive/add', route: '/archive/add' })
    const camera = await screen.findByRole('button', { name: '먼저 어느 곳인지 골라 주세요' })
    expect(camera).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: '창문' }))
    await userEvent.click(screen.getByRole('button', { name: '눌러서 찍기' }))
    await userEvent.click(await screen.findByRole('button', { name: '찍기' }))

    await waitFor(() => expect(captureService.uploadPhoto).toHaveBeenCalledTimes(1))
    const sent = vi.mocked(captureService.uploadPhoto).mock.calls[0]![0]
    expect(sent).toMatchObject({ phase: 'ADDITION', spaceCode: 'WINDOW', shotType: 'CLOSE', spaceStatus: 'DEFECT', recordId: 'r1' })

    await userEvent.click(await screen.findByRole('button', { name: '곰팡이' }))
    await userEvent.click(screen.getByRole('button', { name: '입주 날엔 못 봄' }))
    await userEvent.type(screen.getByLabelText(/어떤 흠인지 짧게/), '창틀 아래 물')
    const save = screen.getByRole('button', { name: '추가 기록 남기기' })
    await waitFor(() => expect(save).toBeEnabled())
    await userEvent.click(save)

    await waitFor(() => expect(recordLateService.registerAddition).toHaveBeenCalledTimes(1))
    const [recordId, body, key] = vi.mocked(recordLateService.registerAddition).mock.calls[0]!
    expect(recordId).toBe('r1')
    expect(body).toEqual({ photoNos: [sent.photoNo], label: 'MOLD', text: '창틀 아래 물', lateReason: '입주 날엔 못 봄' })
    expect(key).toMatch(/^[0-9a-f-]{36}$/)
    expect(await screen.findByTestId('elsewhere')).toBeInTheDocument()
  })

  it('등록할 때 기간이 지났다고 거절되면 끝났다는 안내로 바뀐다', async () => {
    vi.mocked(recordLateService.registerAddition).mockRejectedValue(apiError(422, 'ADDITION_PERIOD_ENDED'))
    renderAt(<AddPage />, { path: '/archive/add', route: '/archive/add' })
    await userEvent.click(await screen.findByRole('button', { name: '현관' }))
    await userEvent.click(screen.getByRole('button', { name: '눌러서 찍기' }))
    await userEvent.click(await screen.findByRole('button', { name: '찍기' }))
    const save = await screen.findByRole('button', { name: '추가 기록 남기기' })
    await waitFor(() => expect(save).toBeEnabled())
    await userEvent.click(save)
    expect(await screen.findByText('추가 기록 기간이 끝났어요')).toBeInTheDocument()
  })

  it('올라가지 않은 사진이 있으면 남기기가 닫혀 있다', async () => {
    vi.mocked(captureService.uploadPhoto).mockRejectedValue(apiError(503, 'DEPENDENCY_UNAVAILABLE'))
    renderAt(<AddPage />, { path: '/archive/add', route: '/archive/add' })
    await userEvent.click(await screen.findByRole('button', { name: '현관' }))
    await userEvent.click(screen.getByRole('button', { name: '눌러서 찍기' }))
    await userEvent.click(await screen.findByRole('button', { name: '찍기' }))
    expect(await screen.findByText('아직 안 올라감')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '추가 기록 남기기' })).toBeDisabled()
  })
})

describe('T-17 퇴거 촬영', () => {
  const at = (space: string) => ({ path: `/moveout/shoot/${space}`, route: '/moveout/shoot/:space' })

  it('진행판에서 누르면 중간 화면 없이 바로 카메라가 열리고 입주 사진을 크게 볼 수 있다', async () => {
    renderAt(<OutShootPage />, at('BATHROOM'))
    expect(await screen.findByRole('button', { name: '찍기' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '욕실 찍기' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '입주 사진 크게 보기' }))
    expect(await screen.findByText(/입주 때 사진/)).toBeInTheDocument()
    expect(captureService.uploadPhoto).not.toHaveBeenCalled()
  })

  it('닫기를 누르면 퇴거 진행판으로 돌아간다', async () => {
    renderAt(<OutShootPage />, at('ROOM'))
    await userEvent.click(await screen.findByRole('button', { name: '닫기' }))
    expect(await screen.findByTestId('elsewhere')).toBeInTheDocument()
  })

  it('입주 때 흠이 있던 공간은 전체와 가까이를 퇴거 시점으로 올리고 흠 있음으로 마친다', async () => {
    vi.mocked(captureService.setSpaceStatus).mockResolvedValue({} as never)
    renderAt(<OutShootPage />, at('BATHROOM'))
    await userEvent.click(await screen.findByRole('button', { name: '찍기' }))
    await waitFor(() => expect(captureService.uploadPhoto).toHaveBeenCalledTimes(1))
    expect(vi.mocked(captureService.uploadPhoto).mock.calls[0]![0]).toMatchObject({ phase: 'MOVE_OUT', shotType: 'WIDE', spaceCode: 'BATHROOM', spaceStatus: 'NO_DEFECT' })
    expect(screen.queryByRole('button', { name: '완료' })).not.toBeInTheDocument()

    await userEvent.click(await screen.findByRole('button', { name: '찍기' }))
    await waitFor(() => expect(captureService.uploadPhoto).toHaveBeenCalledTimes(2))
    expect(vi.mocked(captureService.uploadPhoto).mock.calls[1]![0]).toMatchObject({ phase: 'MOVE_OUT', shotType: 'CLOSE', spaceStatus: 'DEFECT' })

    await userEvent.click(await screen.findByRole('button', { name: '완료' }))
    await waitFor(() => expect(captureService.setSpaceStatus).toHaveBeenCalledWith('r1', 'BATHROOM', { phase: 'MOVE_OUT', status: 'DEFECT' }))
    expect(await screen.findByTestId('elsewhere')).toBeInTheDocument()
  })

  it('흠이 없던 공간은 한 장으로 흠 없음으로 마친다', async () => {
    vi.mocked(captureService.setSpaceStatus).mockResolvedValue({} as never)
    renderAt(<OutShootPage />, at('ROOM'))
    await userEvent.click(await screen.findByRole('button', { name: '찍기' }))
    await userEvent.click(await screen.findByRole('button', { name: '완료' }))
    await waitFor(() => expect(captureService.setSpaceStatus).toHaveBeenCalledWith('r1', 'ROOM', { phase: 'MOVE_OUT', status: 'NO_DEFECT' }))
  })

  it('입주 때 주방 없음이면 퇴거 촬영에 주방 없음 버튼이 있고 퇴거 상태를 해당 없음으로 남긴다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({
      records: [record({ spaces: [{ spaceCode: 'KITCHEN', required: true, filled: true, photoCount: 0, status: 'NOT_APPLICABLE', photos: [] }] })],
    } as never)
    vi.mocked(captureService.setSpaceStatus).mockResolvedValue({} as never)
    renderAt(<OutShootPage />, at('KITCHEN'))
    await userEvent.click(await screen.findByRole('button', { name: '주방 없음' }))
    await waitFor(() => expect(captureService.setSpaceStatus).toHaveBeenCalledWith('r1', 'KITCHEN', { phase: 'MOVE_OUT', status: 'NOT_APPLICABLE' }))
    expect(captureService.uploadPhoto).not.toHaveBeenCalled()
    expect(await screen.findByTestId('elsewhere')).toBeInTheDocument()
  })

  it('입주 때 주방을 찍었으면 퇴거 촬영에 주방 없음 버튼이 없다', async () => {
    vi.mocked(recordLateService.getMyRecords).mockResolvedValue({
      records: [record({ spaces: [{ spaceCode: 'KITCHEN', required: true, filled: true, photoCount: 1, status: 'NO_DEFECT', photos: [view('k-w', 'WIDE')] }] })],
    } as never)
    renderAt(<OutShootPage />, at('KITCHEN'))
    expect(await screen.findByRole('button', { name: '찍기' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '주방 없음' })).not.toBeInTheDocument()
  })

  it('잘못된 공간 주소는 진행판으로 돌려보낸다', async () => {
    renderAt(<OutShootPage />, at('GARAGE'))
    expect(await screen.findByTestId('elsewhere')).toBeInTheDocument()
  })
})
