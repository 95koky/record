import { useEffect, useRef, useState } from 'react'
import {
  captureAndProcess,
  CaptureCancelledError,
  CaptureUnavailableError,
  createCameraSession,
  LocationRemainsError,
  type CameraSession,
  type ProcessedPhoto,
} from '@/features/photo'
import { useUiStore } from '@/store'

/**
 * 촬영 화면 공통 동작: 카메라 열기(컴퓨터 브라우저는 미리보기 연결), 한 장 찍어 처리하기, 실패 안내.
 * T-05·T-13·T-17 이 함께 쓴다. 올리는 일은 화면마다 다르므로 여기서는 하지 않는다.
 */
export function useCameraShooter() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [session] = useState<CameraSession>(() => createCameraSession())
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [ready, setReady] = useState(!session.needsPreview)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!session.needsPreview || !videoRef.current) return
    let cancelled = false
    session
      .attach(videoRef.current)
      .then(() => !cancelled && setReady(true))
      .catch((cause: unknown) => !cancelled && setCameraError(cause instanceof Error ? cause.message : '카메라를 열지 못했어요'))
    return () => {
      cancelled = true
      session.release()
    }
  }, [session])

  /** 찍어서 줄이고 위치값을 뺀 사진을 돌려준다. 취소·실패하면 null(안내는 이미 띄움) */
  const shoot = async (): Promise<ProcessedPhoto | null> => {
    if (busy) return null
    setBusy(true)
    try {
      return await captureAndProcess(session.port)
    } catch (cause) {
      if (cause instanceof CaptureCancelledError) return null
      if (cause instanceof CaptureUnavailableError) setCameraError(cause.message)
      else if (cause instanceof LocationRemainsError) useUiStore.getState().showToast(cause.message)
      else useUiStore.getState().showToast('사진을 만들지 못했어요. 다시 찍어 주세요')
      return null
    } finally {
      setBusy(false)
    }
  }

  return { videoRef, session, cameraError, ready, busy, shoot }
}

export type CameraShooter = ReturnType<typeof useCameraShooter>
