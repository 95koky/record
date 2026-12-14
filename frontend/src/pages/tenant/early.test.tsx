import { fireEvent, screen, waitFor } from '@testing-library/react'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const service = vi.hoisted(() => ({
  loginTenantWithKakao: vi.fn(),
  createRecordWithHouseInfo: vi.fn(),
  getProgressBoard: vi.fn(),
  setSpaceStatus: vi.fn(),
  uploadPhoto: vi.fn(),
  deleteDraftPhoto: vi.fn(),
  saveDefectDetail: vi.fn(),
  getFinalCheck: vi.fn(),
  confirmRecord: vi.fn(),
}))
vi.mock('@/services/api/captureService', () => ({ captureService: service }))
vi.mock('@capacitor/preferences', () => ({
  Preferences: { get: async () => ({ value: null }), set: async () => undefined, remove: async () => undefined },
}))
vi.mock('@/lib/notifications', () => ({ storeAlertDates: async () => undefined }))
vi.mock('@capacitor/app', () => ({ App: { addListener: async () => ({ remove: async () => undefined }) } }))
vi.mock('@capacitor/browser', () => ({ Browser: { open: async () => undefined, close: async () => undefined } }))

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

import { renderAt } from '@/test/render'
import { useAuthStore } from '@/store'
import { useDraftStore } from '@/store/draftStore'
import type { DraftPhoto } from '@/features/capture/draftTypes'
import type { SpaceCode } from '@/features/capture/spaces'
import WelcomePage from './WelcomePage'
import HousePage from './HousePage'
import ReviewPage from './ReviewPage'
import SealedPage from './SealedPage'
import ShootPage from './ShootPage'
import BoardPage from './BoardPage'

const RECORD = '3f2b8c1e-6a4d-4e2f-9b7a-1c2d3e4f5a6b'

function ok(photoNo: string, spaceCode: SpaceCode, shotType: 'WIDE' | 'CLOSE' = 'WIDE'): DraftPhoto {
  return { photoNo, spaceCode, shotType, upload: 'uploaded', detailSaved: true, mismatchRetried: false }
}
function seedAllFilled() {
  useDraftStore.setState({
    recordId: RECORD,
    hydratedFor: RECORD,
    house: { address: '서울시 관악구 봉천로 123', addressDetail: '', moveInDate: '2026-12-08', moveOutDate: null },
    spaces: {
      ENTRANCE: { status: 'NO_DEFECT', photos: [ok('a', 'ENTRANCE')] },
      ROOM: { status: 'NO_DEFECT', photos: [ok('b', 'ROOM')] },
      KITCHEN: { status: 'NOT_APPLICABLE', photos: [] },
      BATHROOM: { status: 'DEFECT', photos: [ok('c', 'BATHROOM'), ok('d', 'BATHROOM', 'CLOSE')] },
      WINDOW: { status: 'NO_DEFECT', photos: [ok('e', 'WINDOW')] },
      OTHER_ROOM: { status: 'NOT_APPLICABLE', photos: [] },
      BALCONY: { status: 'NOT_APPLICABLE', photos: [] },
      CLOSET: { status: 'NOT_APPLICABLE', photos: [] },
      APPLIANCE: { status: 'NOT_APPLICABLE', photos: [] },
    },
  })
}

function apiError(status: number, code: string, details?: Record<string, unknown>) {
  const config = { headers: {} } as InternalAxiosRequestConfig
  return new AxiosError('fail', String(status), config, null, {
    status,
    statusText: '',
    headers: {},
    config,
    data: { code, message: '서버 문장', traceId: 't', details },
  })
}

beforeEach(() => {
  Object.values(service).forEach((fn) => fn.mockReset())
  shoot.mockReset()
  useDraftStore.getState().reset()
  useAuthStore.getState().clearAuth()
  window.__runtime_config__ = { API_MODE: 'mock', KAKAO_CLIENT_ID: '', KAKAO_APP_REDIRECT_URI: '' }
  URL.createObjectURL = vi.fn(() => 'blob:test')
  URL.revokeObjectURL = vi.fn()
  service.getFinalCheck.mockResolvedValue({
    recordId: RECORD,
    requiredFilledCount: 4,
    missingRequired: [],
    photoCount: 4,
    defectCount: 1,
    notApplicableSpaces: [],
    additionDeadline: '2026-12-16T00:00:00+09:00',
    additionAvailableAfterConfirm: true,
    canConfirm: true,
  })
})

describe('T-01 시작하기', () => {
  it('동의 3칸을 모두 확인하기 전에는 시작 버튼이 막혀 있다', () => {
    renderAt(<WelcomePage />, { path: '/welcome' })
    const start = screen.getByRole('button', { name: /카카오로 시작하기/ })
    expect(start).toBeDisabled()
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    expect(start).toBeEnabled()
  })

  it('로그인하면 nextScreen 에 따라 이어서 간다(집 정보)', async () => {
    service.loginTenantWithKakao.mockResolvedValue({
      accessToken: 'tok',
      tokenType: 'Bearer',
      expiresIn: 3600,
      memberId: 'm',
      nextScreen: 'HOUSE_INFO',
    })
    renderAt(<WelcomePage />, { path: '/welcome' })
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: /카카오로 시작하기/ }))
    await waitFor(() => expect(service.loginTenantWithKakao).toHaveBeenCalled())
    expect(service.loginTenantWithKakao.mock.calls[0]?.[0].consent).toMatchObject({
      privacyAgreed: true,
      over14Confirmed: true,
    })
    await waitFor(() => expect(useAuthStore.getState().token).toBe('tok'))
  })

  it('로그인이 거절되면 안내 문구를 보여 준다', async () => {
    service.loginTenantWithKakao.mockRejectedValue(apiError(401, 'KAKAO_AUTH_FAILED'))
    renderAt(<WelcomePage />, { path: '/welcome' })
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: /카카오로 시작하기/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('로그인해야 기록을 시작할 수 있어요')
  })
})

describe('T-02 입주 정보', () => {
  it('주소와 입주일이 있어야 시작할 수 있고, 오늘보다 뒤 날짜는 막는다', () => {
    renderAt(<HousePage />, { path: '/house' })
    const submit = screen.getByRole('button', { name: '기록 시작' })
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByLabelText('집 주소'), { target: { value: '서울시 관악구 봉천로 123' } })
    fireEvent.change(screen.getByLabelText('입주일'), { target: { value: '2999-01-01' } })
    expect(submit).toBeDisabled()
    expect(screen.getByText(/입주일은 .+부터 오늘까지만 적을 수 있어요/)).toBeInTheDocument()
    // D-05: 오늘부터 2년 전보다 앞선 날짜도 막는다
    fireEvent.change(screen.getByLabelText('입주일'), { target: { value: '1900-01-01' } })
    expect(submit).toBeDisabled()
    expect(screen.getByText(/입주일은 .+부터 오늘까지만 적을 수 있어요/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('입주일'), { target: { value: '2026-12-08' } })
    expect(submit).toBeEnabled()
  })

  it('저장하면 기록 번호를 초안에 담고 다음 화면으로 간다', async () => {
    service.createRecordWithHouseInfo.mockResolvedValue({ recordId: RECORD, moveOutAlertDates: [] })
    renderAt(<HousePage />, { path: '/house', route: '/house' })
    fireEvent.change(screen.getByLabelText('집 주소'), { target: { value: '서울시 관악구 봉천로 123' } })
    fireEvent.change(screen.getByLabelText('입주일'), { target: { value: '2026-12-08' } })
    fireEvent.click(screen.getByRole('button', { name: '기록 시작' }))
    await waitFor(() => expect(useDraftStore.getState().recordId).toBe(RECORD))
    expect(service.createRecordWithHouseInfo).toHaveBeenCalledWith({
      address: '서울시 관악구 봉천로 123',
      addressDetail: '',
      moveInDate: '2026-12-08',
      moveOutDate: null,
    })
    expect(await screen.findByTestId('elsewhere')).toBeInTheDocument()
  })
})

describe('T-02 입주 정보: 서버가 동·호수 빈 칸을 거절할 때', () => {
  it('동·호수 칸 검사 실패를 안내문으로 풀어 보여 준다', async () => {
    const config = { headers: {} } as InternalAxiosRequestConfig
    service.createRecordWithHouseInfo.mockRejectedValue(
      new AxiosError('bad', '400', config, null, {
        status: 400,
        statusText: '',
        headers: {},
        config,
        data: {
          code: 'VALIDATION_FAILED',
          message: '입력값을 확인해 주세요',
          fieldErrors: [{ field: 'addressDetail', reason: 'String should have at least 1 character' }],
        },
      }),
    )
    renderAt(<HousePage />, { path: '/house', route: '/house' })
    fireEvent.change(screen.getByLabelText('집 주소'), { target: { value: '서울시 관악구 봉천로 123' } })
    fireEvent.change(screen.getByLabelText('입주일'), { target: { value: '2026-12-08' } })
    fireEvent.click(screen.getByRole('button', { name: '기록 시작' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('동·호수를 적어 주세요')
  })
})

describe('T-04 진행판', () => {
  it('필수 4곳 중 채운 곳을 세고 다음에 찍을 곳을 알려 준다', () => {
    useDraftStore.setState({
      recordId: RECORD,
      hydratedFor: RECORD,
      house: { address: '서울시 관악구 봉천로 123', addressDetail: '', moveInDate: '2026-12-08', moveOutDate: null },
      spaces: { ENTRANCE: { status: 'NO_DEFECT', photos: [ok('a', 'ENTRANCE')] } },
    })
    service.getProgressBoard.mockResolvedValue({ recordId: RECORD, spaces: [] })
    renderAt(<BoardPage />, { path: '/record' })
    expect(screen.getByText('1곳')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '방 찍기' })).toBeInTheDocument()
    expect(screen.getByText(/창문은 필수 4곳 중 3곳을 채운 뒤에/)).toBeInTheDocument()
  })

  it('아직 안 올라간 사진이 있으면 알리고 다시 올리기를 준다', () => {
    useDraftStore.setState({
      recordId: RECORD,
      hydratedFor: RECORD,
      spaces: { ENTRANCE: { status: 'NO_DEFECT', photos: [{ ...ok('a', 'ENTRANCE'), upload: 'pending' }] } },
    })
    renderAt(<BoardPage />, { path: '/record' })
    expect(screen.getByText(/아직 올라가지 않은 사진이 있어요/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '모두 다시 올리기' })).toBeInTheDocument()
  })
})

describe('T-05 촬영', () => {
  it('찍으면 사진이 초안에 들어가고 바로 올린다. 사진첩을 고르는 길은 없다', async () => {
    useDraftStore.setState({ recordId: RECORD, hydratedFor: RECORD, spaces: {} })
    shoot.mockResolvedValue({
      blob: new Blob(['x'], { type: 'image/jpeg' }),
      clientHash: 'a'.repeat(64),
      capturedAt: '2026-12-08T14:02:11+09:00',
      width: 10,
      height: 10,
      byteLength: 1,
    })
    service.uploadPhoto.mockResolvedValue({
      photoNo: 'x',
      receivedAt: '2026-12-08T14:02:15+09:00',
      hashMatch: 'MATCH',
      countedAsFilled: true,
      duplicate: false,
    })
    renderAt(<ShootPage />, { path: '/record/shoot/ENTRANCE', route: '/record/shoot/:space' })
    expect(document.querySelector('input[type="file"]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '찍기' }))
    await waitFor(() => expect(service.uploadPhoto).toHaveBeenCalled())
    expect(service.uploadPhoto.mock.calls[0]?.[0]).toMatchObject({ spaceCode: 'ENTRANCE', shotType: 'WIDE', phase: 'MOVE_IN' })
    await waitFor(() => expect(useDraftStore.getState().spaces.ENTRANCE?.photos[0]?.upload).toBe('uploaded'))
    expect(await screen.findByText('1/5')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '완료' })).toBeInTheDocument()
  })

  it('5장이 되면 셔터가 막힌다', () => {
    useDraftStore.setState({
      recordId: RECORD,
      hydratedFor: RECORD,
      spaces: {
        ROOM: { status: 'NO_DEFECT', photos: ['1', '2', '3', '4', '5'].map((n) => ok(n, 'ROOM')) },
      },
    })
    renderAt(<ShootPage />, { path: '/record/shoot/ROOM', route: '/record/shoot/:space' })
    expect(screen.getByRole('button', { name: '5장을 모두 찍었어요' })).toBeDisabled()
  })

  it('주방에서는 사진 없이 "주방 없음"으로 채울 수 있다', async () => {
    useDraftStore.setState({ recordId: RECORD, hydratedFor: RECORD, spaces: {} })
    service.setSpaceStatus.mockResolvedValue({ recordId: RECORD, spaceCode: 'KITCHEN', phase: 'MOVE_IN', status: 'NOT_APPLICABLE', filled: true })
    renderAt(<ShootPage />, { path: '/record/shoot/KITCHEN', route: '/record/shoot/:space' })
    fireEvent.click(screen.getByRole('button', { name: '주방 없음' }))
    await waitFor(() => expect(service.setSpaceStatus).toHaveBeenCalledWith(RECORD, 'KITCHEN', { phase: 'MOVE_IN', status: 'NOT_APPLICABLE' }))
    await waitFor(() => expect(useDraftStore.getState().spaces.KITCHEN?.status).toBe('NOT_APPLICABLE'))
  })
})

describe('T-08 최종 확인 · T-09 확정', () => {
  it('찍지 않은 선택 공간을 확인해야 확정 버튼이 열린다', () => {
    seedAllFilled()
    useDraftStore.setState((state) => ({
      spaces: { ...state.spaces, WINDOW: { status: null, photos: [] } },
      skippedChecked: false,
    }))
    renderAt(<ReviewPage />, { path: '/record/review' })
    const confirm = screen.getByRole('button', { name: '입주 기록 확정' })
    expect(confirm).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: /찍지 않은 곳을 확인했어요/ }))
    expect(confirm).toBeEnabled()
  })

  it('확정하면 확정 결과를 담고 확정 화면으로 간다. 요청 키를 함께 보낸다', async () => {
    seedAllFilled()
    service.confirmRecord.mockResolvedValue({
      recordId: RECORD,
      phase: 'MOVE_IN',
      confirmedAt: '2026-12-08T15:10:00+09:00',
      firstConfirmation: true,
      lockedPhotoCount: 4,
      replayed: false,
    })
    renderAt(<ReviewPage />, { path: '/record/review', route: '/record/review' })
    fireEvent.click(screen.getByRole('button', { name: '입주 기록 확정' }))
    fireEvent.click(await screen.findByRole('button', { name: '확정하기' }))
    await waitFor(() => expect(service.confirmRecord).toHaveBeenCalled())
    const [recordId, phase, key] = service.confirmRecord.mock.calls[0]!
    expect(recordId).toBe(RECORD)
    expect(phase).toBe('MOVE_IN')
    expect(key).toMatch(/^[0-9a-f-]{36}$/)
    await waitFor(() => expect(useDraftStore.getState().confirmation?.firstConfirmation).toBe(true))
  })

  it('조건이 안 맞아 거절되면 다시 찍을 공간을 알려 준다(N-04)', async () => {
    seedAllFilled()
    service.confirmRecord.mockRejectedValue(apiError(422, 'CONFIRM_REQUIREMENTS_UNMET', { spacesToReupload: ['BATHROOM'] }))
    renderAt(<ReviewPage />, { path: '/record/review' })
    fireEvent.click(screen.getByRole('button', { name: '입주 기록 확정' }))
    fireEvent.click(await screen.findByRole('button', { name: '확정하기' }))
    expect(await screen.findByRole('button', { name: '욕실 다시 찍기' })).toBeInTheDocument()
    expect(useDraftStore.getState().confirmation).toBeNull()
  })

  it('입주 7일이 지났으면 덧붙이기 기간이 없다고 알린다(N-05)', async () => {
    seedAllFilled()
    service.getFinalCheck.mockResolvedValue({
      recordId: RECORD,
      requiredFilledCount: 4,
      missingRequired: [],
      photoCount: 4,
      defectCount: 1,
      notApplicableSpaces: [],
      additionDeadline: '2026-12-01T00:00:00+09:00',
      additionAvailableAfterConfirm: false,
      canConfirm: true,
    })
    renderAt(<ReviewPage />, { path: '/record/review' })
    expect(await screen.findByText(/덧붙이는 기간이 없어요/)).toBeInTheDocument()
  })

  it('확정 화면은 확정 시각과 덧붙이기 마지막 날을 보여 준다', async () => {
    seedAllFilled()
    useDraftStore.getState().setConfirmation({
      recordId: RECORD,
      phase: 'MOVE_IN',
      confirmedAt: '2026-12-08T15:10:00+09:00',
      firstConfirmation: true,
      lockedPhotoCount: 4,
      replayed: false,
    })
    renderAt(<SealedPage />, { path: '/record/sealed' })
    expect(screen.getByText('입주 기록을 잠갔어요')).toBeInTheDocument()
    expect(screen.getByText(/12월 8일 오후 3:10 확정/)).toBeInTheDocument()
    expect(await screen.findByText('12월 15일까지 사진을 덧붙일 수 있어요')).toBeInTheDocument()
  })

  it('확정 전에 확정 화면을 열면 진행판으로 돌려보낸다', () => {
    seedAllFilled()
    renderAt(<SealedPage />, { path: '/record/sealed', route: '/record/sealed' })
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument()
  })
})

describe('새로고침해서 바로 연 화면(BR-05 잔여)', () => {
  const board = {
    recordId: RECORD,
    spaces: [{ spaceCode: 'ENTRANCE', status: 'NO_DEFECT', photos: [] }],
  }

  it('초안이 비어 있으면 서버 진행판을 먼저 불러온 뒤에 최종 확인 화면을 그린다', async () => {
    useDraftStore.setState({ recordId: RECORD })
    service.getProgressBoard.mockResolvedValue(board)
    renderAt(<ReviewPage />, { path: '/record/review' })
    expect(screen.getByText('기록을 불러오는 중이에요')).toBeInTheDocument()
    await waitFor(() => expect(useDraftStore.getState().hydratedFor).toBe(RECORD))
    expect(service.getProgressBoard).toHaveBeenCalledWith(RECORD, 'MOVE_IN')
    expect(useDraftStore.getState().spaces.ENTRANCE?.status).toBe('NO_DEFECT')
    await waitFor(() => expect(screen.queryByText('기록을 불러오는 중이에요')).toBeNull())
  })

  it('촬영 화면도 같다. 불러오기 전에는 빈 화면을 그리지 않는다', async () => {
    useDraftStore.setState({ recordId: RECORD })
    service.getProgressBoard.mockResolvedValue(board)
    renderAt(<ShootPage />, { path: '/record/shoot/ENTRANCE', route: '/record/shoot/:space' })
    expect(screen.getByText('기록을 불러오는 중이에요')).toBeInTheDocument()
    await waitFor(() => expect(useDraftStore.getState().hydratedFor).toBe(RECORD))
  })

  it('불러오기에 실패하면 다시 시도를 보여 준다', async () => {
    useDraftStore.setState({ recordId: RECORD })
    service.getProgressBoard.mockRejectedValue(apiError(503, 'SERVICE_UNAVAILABLE'))
    renderAt(<ReviewPage />, { path: '/record/review' })
    // 불러오기는 한 번 더 시도하므로(retry 1) 기본 대기보다 길게 기다린다
    expect(await screen.findByRole('button', { name: '다시 시도' }, { timeout: 4000 })).toBeInTheDocument()
  })

  it('이 기기에서 방금 시작한 기록은 다시 불러오지 않고 바로 그린다', () => {
    seedAllFilled()
    service.getProgressBoard.mockResolvedValue(board)
    renderAt(<ReviewPage />, { path: '/record/review' })
    expect(screen.queryByText('기록을 불러오는 중이에요')).toBeNull()
  })
})

describe('보관 기간 안내(퇴거 예정일부터 2년)', () => {
  it('시작 화면의 세 번째 동의 문구와 처리방침 요약이 같은 기간을 알린다', () => {
    renderAt(<WelcomePage />, { path: '/welcome' })
    expect(screen.getByText(/퇴거 예정일부터 2년간 보관하는 것을 확인했어요/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /개인정보/ }))
    expect(screen.getByText(/입력하신 퇴거 예정일부터 2년간 보관해요\. 퇴거 예정일을 적지 않으면 적을 때까지 보관해요\./)).toBeInTheDocument()
  })
})

describe('문의 창구와 탈퇴 안내', () => {
  it('문의 창구가 없으면 준비 중 안내, 있으면 그 주소를 알린다', async () => {
    const { inquiryMessage, INQUIRY_NOTICE } = await import('@/lib/inquiry')
    window.__runtime_config__ = { ...window.__runtime_config__, INQUIRY_CONTACT: '' }
    expect(inquiryMessage()).toBe(INQUIRY_NOTICE)
    window.__runtime_config__ = { ...window.__runtime_config__, INQUIRY_CONTACT: 'help@example.test' }
    expect(inquiryMessage()).toBe('문의는 help@example.test 로 보내 주세요')
  })

  it('처리방침 요약에 탈퇴·삭제 안내가 있다', () => {
    renderAt(<WelcomePage />, { path: '/welcome' })
    fireEvent.click(screen.getByRole('button', { name: /개인정보/ }))
    expect(screen.getByText(/탈퇴를 원하시면 문의하기로 알려 주세요\. 확인한 뒤 내 사진과 기록을 지워 드려요\./)).toBeInTheDocument()
  })
})
