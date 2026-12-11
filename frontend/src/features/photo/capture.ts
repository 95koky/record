import { processPhoto } from './process'
import { browserImageCodec } from './canvasCodec'
import type { CapturePort, ImageCodec, ProcessedPhoto } from './types'

/** 카메라로 한 장 찍고 위치값 제거·줄이기·지문값 계산까지 마친 사진을 돌려준다 */
export async function captureAndProcess(
  port: CapturePort,
  codec: ImageCodec = browserImageCodec,
): Promise<ProcessedPhoto> {
  const raw = await port.capture()
  return processPhoto(raw.blob, codec, { fallbackCapturedAt: raw.exifCapturedAt })
}
