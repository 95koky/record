import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const upload = vi.fn()
const detail = vi.fn()
vi.mock('@/services/api/captureService', () => ({
  captureService: {
    uploadPhoto: (...args: unknown[]) => upload(...args),
    saveDefectDetail: (...args: unknown[]) => detail(...args),
  },
}))

import { useDraftStore } from '@/store/draftStore'
import { useUiStore } from '@/store'
import { statusForUpload, uploadDraftPhoto } from './usePhotoUpload'
import type { DraftPhoto } from '@/features/capture/draftTypes'

const RECORD = '3f2b8c1e-6a4d-4e2f-9b7a-1c2d3e4f5a6b'
const reply = (hashMatch: 'MATCH' | 'MISMATCH') => ({
  photoNo: 'p1',
  receivedAt: '2026-12-08T14:02:15+09:00',
  hashMatch,
  countedAsFilled: hashMatch === 'MATCH',
  duplicate: false,
})

function apiError(status: number, code: string): AxiosError {
  const config = { headers: {} } as InternalAxiosRequestConfig
  return new AxiosError('fail', String(status), config, null, {
    status,
    statusText: '',
    headers: {},
    config,
    data: { code, message: '서버 문장', traceId: 't' },
  })
}

function seed(partial: Partial<DraftPhoto> = {}) {
  useDraftStore.setState({
    recordId: RECORD,
    spaces: {
      ROOM: {
        status: null,
        photos: [
          {
            photoNo: 'p1',
            spaceCode: 'ROOM',
            shotType: 'WIDE',
            upload: 'uploading',
            file: new Blob(['x']),
            clientHash: 'a'.repeat(64),
            detailSaved: true,
            mismatchRetried: false,
            ...partial,
          },
        ],
      },
    },
  })
}
const photoNow = () => useDraftStore.getState().spaces.ROOM?.photos[0]

beforeEach(() => {
  upload.mockReset()
  detail.mockReset()
  useDraftStore.getState().reset()
  useUiStore.setState({ toast: null })
})

describe('statusForUpload', () => {
  it('가까이 사진은 흠 있음, 전체 사진은 고른 값 또는 흠 없음', () => {
    expect(statusForUpload(null, 'CLOSE')).toBe('DEFECT')
    expect(statusForUpload(null, 'WIDE')).toBe('NO_DEFECT')
    expect(statusForUpload('DEFECT', 'WIDE')).toBe('DEFECT')
  })
})

describe('uploadDraftPhoto', () => {
  it('성공하면 올라감으로 바꾸고 파일을 놓는다. 사진 번호·지문값·시각을 함께 보낸다', async () => {
    seed({ capturedAt: '2026-12-08T14:02:11+09:00' })
    upload.mockResolvedValue(reply('MATCH'))
    await uploadDraftPhoto('p1')
    expect(photoNow()).toMatchObject({ upload: 'uploaded', file: undefined })
    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({
        recordId: RECORD,
        photoNo: 'p1',
        spaceCode: 'ROOM',
        spaceStatus: 'NO_DEFECT',
        shotType: 'WIDE',
        phase: 'MOVE_IN',
        clientHash: 'a'.repeat(64),
        capturedAt: '2026-12-08T14:02:11+09:00',
      }),
    )
  })

  it('지문값이 안 맞으면 같은 사진을 1회 다시 올리고, 또 안 맞으면 다시 찍기 상태', async () => {
    seed()
    upload.mockResolvedValue(reply('MISMATCH'))
    await uploadDraftPhoto('p1')
    expect(upload).toHaveBeenCalledTimes(2)
    expect(upload.mock.calls[0]?.[0].photoNo).toBe(upload.mock.calls[1]?.[0].photoNo)
    expect(photoNow()?.upload).toBe('mismatch')
  })

  it('처음엔 안 맞고 다시 올리니 맞으면 올라감', async () => {
    seed()
    upload.mockResolvedValueOnce(reply('MISMATCH')).mockResolvedValueOnce(reply('MATCH'))
    await uploadDraftPhoto('p1')
    expect(photoNow()?.upload).toBe('uploaded')
  })

  it('인터넷이 끊기면 아직 안 올라감으로 두고 파일은 남긴다', async () => {
    seed()
    upload.mockRejectedValue(new AxiosError('Network Error'))
    await uploadDraftPhoto('p1')
    expect(photoNow()).toMatchObject({ upload: 'pending' })
    expect(photoNow()?.file).toBeInstanceOf(Blob)
    expect(useUiStore.getState().toast?.text).toContain('인터넷')
  })

  it('위치값 때문에 거절되면 그 사진을 초안에서 뺀다', async () => {
    seed()
    upload.mockRejectedValue(apiError(422, 'PHOTO_HAS_LOCATION'))
    await uploadDraftPhoto('p1')
    expect(photoNow()).toBeUndefined()
    expect(useUiStore.getState().toast?.text).toContain('위치')
  })

  it('올라간 뒤 저장 안 된 상세 글이 있으면 이어서 저장한다', async () => {
    seed({ label: 'MOLD', text: '천장', detailSaved: false })
    upload.mockResolvedValue(reply('MATCH'))
    detail.mockResolvedValue({})
    await uploadDraftPhoto('p1')
    expect(detail).toHaveBeenCalledWith('p1', { label: 'MOLD', text: '천장' })
    expect(photoNow()?.detailSaved).toBe(true)
  })

  it('이름표를 지운 사진은 label 칸 없이 text 만 보낸다(서버는 칸 없음을 지움으로 저장)', async () => {
    seed({ label: null, text: '닦아도 남음', detailSaved: false })
    upload.mockResolvedValue(reply('MATCH'))
    detail.mockResolvedValue({})
    await uploadDraftPhoto('p1')
    expect(detail).toHaveBeenCalledWith('p1', { text: '닦아도 남음' })
    expect(detail.mock.calls[0]?.[1]).not.toHaveProperty('label')
  })

  it('서버가 한 공간 5장 초과(409)로 거절하면 그 사진을 초안에서 뺀다', async () => {
    seed()
    upload.mockRejectedValue(apiError(409, 'SPACE_PHOTO_LIMIT_EXCEEDED'))
    await uploadDraftPhoto('p1')
    expect(photoNow()).toBeUndefined()
    expect(useUiStore.getState().toast?.text).toContain('5장')
  })

  it('파일이 없는(이미 서버에 있는) 사진은 보내지 않는다', async () => {
    seed({ file: undefined })
    await uploadDraftPhoto('p1')
    expect(upload).not.toHaveBeenCalled()
  })
})
