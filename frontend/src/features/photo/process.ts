import { hasGpsTag, readCapturedAt, stripMetadata, hasExifSegment } from './exif'
import { sha256Hex } from './hash'
import { PHOTO_LIMITS, type ImageCodec, type ProcessedPhoto } from './types'

export interface ProcessOptions {
  /** 카메라가 따로 알려 준 촬영 시각. 파일 안에서 읽은 값이 없을 때만 쓴다 */
  fallbackCapturedAt?: string
}

/** 줄이기·다시 그리기 뒤에도 위치값이 남아 있으면 올리지 않는다 */
export class LocationRemainsError extends Error {
  constructor() {
    super('위치 정보를 지우지 못했어요. 다시 찍어 주세요')
    this.name = 'LocationRemainsError'
  }
}

/**
 * 사진 처리 순서(부록 B-2, 순서 고정).
 * 2) 줄이기 전 원본에서 촬영 시각을 읽고
 * 3) 그림으로 다시 그려 긴 변 2,560 이하·2MB 안팎의 JPEG 로 만들며(위치값이 빠짐, 구간도 한 번 더 잘라 냄)
 * 4) 그 파일 그대로 지문값을 계산한다.
 * 5) 올릴 때는 이 blob 을 그대로 쓴다(지문값을 계산한 뒤 다시 인코딩하지 않음).
 */
export async function processPhoto(
  original: Blob,
  codec: ImageCodec,
  options: ProcessOptions = {},
): Promise<ProcessedPhoto> {
  const originalBytes = new Uint8Array(await original.arrayBuffer())
  const capturedAt = readCapturedAt(originalBytes) ?? options.fallbackCapturedAt

  const image = await codec.decode(original)
  try {
    let rendered: Blob | null = null
    for (const quality of PHOTO_LIMITS.qualities) {
      rendered = await image.render(PHOTO_LIMITS.maxEdge, quality)
      if (rendered.size <= PHOTO_LIMITS.targetBytes) break
    }
    if (!rendered) throw new Error('사진을 만들지 못했어요')

    const cleaned = stripMetadata(new Uint8Array(await rendered.arrayBuffer()))
    if (hasGpsTag(cleaned) || hasExifSegment(cleaned)) throw new LocationRemainsError()

    const blob = new Blob([cleaned.slice().buffer], { type: 'image/jpeg' })
    const scale = Math.min(1, PHOTO_LIMITS.maxEdge / Math.max(image.width, image.height))
    return {
      blob,
      clientHash: await sha256Hex(blob),
      capturedAt,
      width: Math.round(image.width * scale),
      height: Math.round(image.height * scale),
      byteLength: blob.size,
    }
  } finally {
    image.dispose()
  }
}
