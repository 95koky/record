import { CaptureUnavailableError, PHOTO_LIMITS, type CapturePort, type RawCapture } from './types'

/**
 * 앱 안 카메라 화면(안드로이드 앱 웹뷰와 컴퓨터 브라우저). 파일 고르기가 아니라 카메라 화면에서 직접 찍는다.
 * 앱에서는 웹뷰의 카메라 요청을 Capacitor(BridgeWebChromeClient.onPermissionRequest)가 안드로이드 권한 요청으로 넘긴다
 */
export interface WebCamera {
  port: CapturePort
  /** 미리보기 화면(video)에 카메라 화면을 이어 준다 */
  attach(video: HTMLVideoElement): Promise<void>
  release(): void
}

function koreanNowIso(date: Date): string {
  // 기기 시계를 한국 시간(+09:00)으로 적는다
  const shifted = new Date(date.getTime() + 9 * 60 * 60 * 1000)
  return `${shifted.toISOString().slice(0, 19)}+09:00`
}

export interface WebCameraOptions {
  /** 카메라 사용을 거절당했을 때 기본 안내 뒤에 붙일 다시 허락하는 방법 */
  deniedHint?: string
}

const DENIED_TEXT = '카메라를 열지 못했어요. 카메라 사용을 허락했는지 확인해 주세요'

function isPermissionDenied(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name
  return name === 'NotAllowedError' || name === 'SecurityError'
}

export function createWebCamera(options: WebCameraOptions = {}): WebCamera {
  let stream: MediaStream | null = null
  let video: HTMLVideoElement | null = null

  const release = () => {
    stream?.getTracks().forEach((track) => track.stop())
    stream = null
    if (video) video.srcObject = null
    video = null
  }

  return {
    async attach(target) {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new CaptureUnavailableError('이 기기에서는 카메라를 쓸 수 없어요')
      }
      release()
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: PHOTO_LIMITS.maxEdge } },
          audio: false,
        })
      } catch (error) {
        const hint = isPermissionDenied(error) && options.deniedHint ? ` ${options.deniedHint}` : ''
        throw new CaptureUnavailableError(`${DENIED_TEXT}${hint}`)
      }
      video = target
      target.srcObject = stream
      await target.play()
    },
    release,
    port: {
      kind: 'web',
      async capture(): Promise<RawCapture> {
        if (!video || video.videoWidth === 0) throw new CaptureUnavailableError('카메라 화면이 아직 준비되지 않았어요')
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        canvas.getContext('2d')?.drawImage(video, 0, 0)
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
        if (!blob) throw new CaptureUnavailableError('사진을 만들지 못했어요')
        return { blob, exifCapturedAt: koreanNowIso(new Date()) }
      },
    },
  }
}
