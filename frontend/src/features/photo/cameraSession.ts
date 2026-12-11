import { Capacitor } from '@capacitor/core'
import { createNativeCamera } from './nativeCamera'
import type { CapturePort } from './types'
import { createWebCamera } from './webCamera'

/** 촬영 화면이 쓰는 카메라. 앱에서는 Camera.getPhoto, 컴퓨터 브라우저에서는 카메라 화면 직접 촬영 */
export interface CameraSession {
  port: CapturePort
  /** 화면 안에 카메라 미리보기를 보여 줘야 하는지(컴퓨터 브라우저) */
  needsPreview: boolean
  attach(video: HTMLVideoElement): Promise<void>
  release(): void
}

export function createCameraSession(): CameraSession {
  if (Capacitor.isNativePlatform()) {
    return { port: createNativeCamera(), needsPreview: false, attach: async () => undefined, release: () => undefined }
  }
  const web = createWebCamera()
  return { port: web.port, needsPreview: true, attach: web.attach, release: web.release }
}
