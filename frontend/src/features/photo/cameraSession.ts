import { Capacitor } from '@capacitor/core'
import { createNativeCamera } from './nativeCamera'
import type { CapturePort } from './types'
import { createWebCamera } from './webCamera'

/**
 * 앱에서 폰 기본 카메라 앱(Camera.getPhoto)을 부를지 정한다. false 면 앱 안 카메라 화면(getUserMedia)을 쓴다.
 * 기본 카메라 앱은 안드로이드에서 렌즈를 고를 수 없고(direction 무시) 앱 밖으로 나가므로 앱 안 화면으로 바꿨다(2026-12-14).
 * 실기기에서 화질·권한 문제가 생기면 true 로 되돌리면 예전 방식으로 돌아간다.
 */
export const USE_NATIVE_CAMERA_APP = false

/** 앱에서 카메라 권한을 거절했을 때 다시 켜는 길 */
const APP_DENIED_HINT = '휴대폰 설정 > 애플리케이션 > 방증 > 권한에서 카메라를 허용한 뒤 이 화면을 다시 열어 주세요'

/** 촬영 화면이 쓰는 카메라. 앱 안 카메라 화면(후면 우선) 또는 폰 기본 카메라 앱 */
export interface CameraSession {
  port: CapturePort
  /** 화면 안에 카메라 미리보기를 보여 줘야 하는지 */
  needsPreview: boolean
  attach(video: HTMLVideoElement): Promise<void>
  release(): void
}

export function createCameraSession(): CameraSession {
  const native = Capacitor.isNativePlatform()
  if (native && USE_NATIVE_CAMERA_APP) {
    return { port: createNativeCamera(), needsPreview: false, attach: async () => undefined, release: () => undefined }
  }
  const web = createWebCamera(native ? { deniedHint: APP_DENIED_HINT } : {})
  return { port: web.port, needsPreview: true, attach: web.attach, release: web.release }
}
