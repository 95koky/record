import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { toKoreanIso } from './exif'
import { CaptureCancelledError, CaptureUnavailableError, PHOTO_LIMITS, type CapturePort, type RawCapture } from './types'

interface CapacitorError {
  message?: string
}

function isCancel(error: unknown): boolean {
  const message = ((error as CapacitorError | null)?.message ?? '').toLowerCase()
  return message.includes('cancel')
}

/**
 * 안드로이드 앱의 카메라(D-02). 사진첩에 저장하지 않고(saveToGallery: false) 카메라에서만 받는다.
 * 돌려받은 파일은 아직 위치값이 있을 수 있어서 processPhoto 를 꼭 거쳐야 한다.
 */
export function createNativeCamera(): CapturePort {
  return {
    kind: 'native',
    async capture(): Promise<RawCapture> {
      let photo
      try {
        photo = await Camera.getPhoto({
          resultType: CameraResultType.Uri,
          source: CameraSource.Camera,
          saveToGallery: false,
          allowEditing: false,
          correctOrientation: true,
          quality: 90,
          width: PHOTO_LIMITS.maxEdge,
          height: PHOTO_LIMITS.maxEdge,
        })
      } catch (error) {
        if (isCancel(error)) throw new CaptureCancelledError()
        throw new CaptureUnavailableError('카메라를 열지 못했어요. 카메라 사용을 허락했는지 확인해 주세요')
      }
      if (!photo.webPath) throw new CaptureUnavailableError('사진을 받지 못했어요')
      const response = await fetch(photo.webPath)
      const exif = photo.exif as { DateTimeOriginal?: string } | undefined
      return { blob: await response.blob(), exifCapturedAt: exif?.DateTimeOriginal ? toKoreanIso(exif.DateTimeOriginal) : undefined }
    },
  }
}
