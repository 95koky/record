import { afterEach, describe, expect, it, vi } from 'vitest'

const isNative = vi.hoisted(() => ({ value: true }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => isNative.value } }))
vi.mock('@capacitor/camera', () => ({ Camera: { getPhoto: vi.fn() }, CameraResultType: {}, CameraSource: {} }))

import { createCameraSession, USE_NATIVE_CAMERA_APP } from '../cameraSession'
import { CaptureUnavailableError } from '../types'

const setGetUserMedia = (impl: () => Promise<MediaStream>) => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(impl) } })
  return navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>
}

const denied = () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' }))

afterEach(() => {
  isNative.value = true
  vi.restoreAllMocks()
})

describe('createCameraSession', () => {
  it('앱에서도 기본 카메라 앱이 아니라 앱 안 카메라 화면을 쓴다', () => {
    expect(USE_NATIVE_CAMERA_APP).toBe(false)
    const session = createCameraSession()
    expect(session.needsPreview).toBe(true)
    expect(session.port.kind).toBe('web')
  })

  it('후면 카메라를 먼저 고르고 소리는 받지 않는다', async () => {
    const getUserMedia = setGetUserMedia(denied)
    await createCameraSession().attach(document.createElement('video')).catch(() => undefined)
    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({ audio: false, video: expect.objectContaining({ facingMode: { ideal: 'environment' } }) }),
    )
  })

  it('앱에서 권한을 거절하면 다시 허락하는 길을 함께 알려 준다', async () => {
    setGetUserMedia(denied)
    const attach = createCameraSession().attach(document.createElement('video'))
    await expect(attach).rejects.toBeInstanceOf(CaptureUnavailableError)
    await expect(createCameraSession().attach(document.createElement('video'))).rejects.toThrow(
      /카메라 사용을 허락했는지 확인해 주세요 휴대폰 설정 > 애플리케이션 > 방증 > 권한/,
    )
  })

  it('컴퓨터 브라우저에서는 휴대폰 설정 안내를 붙이지 않는다', async () => {
    isNative.value = false
    setGetUserMedia(denied)
    await expect(createCameraSession().attach(document.createElement('video'))).rejects.toThrow(
      '카메라를 열지 못했어요. 카메라 사용을 허락했는지 확인해 주세요',
    )
  })

  it('권한 거절이 아닌 실패(카메라 없음 등)에는 설정 안내를 붙이지 않는다', async () => {
    setGetUserMedia(() => Promise.reject(Object.assign(new Error('none'), { name: 'NotFoundError' })))
    await expect(createCameraSession().attach(document.createElement('video'))).rejects.toThrow(
      /^카메라를 열지 못했어요. 카메라 사용을 허락했는지 확인해 주세요$/,
    )
  })
})
