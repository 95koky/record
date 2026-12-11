/** 사진 처리 모듈의 공용 모양 (dev-plan 부록 B-2 사진 처리 5단계) */

/** 카메라가 돌려주는 원본. 아직 위치값이 들어 있을 수 있다 */
export interface RawCapture {
  blob: Blob
  /** 카메라 쪽이 따로 알려 준 촬영 시각(없으면 파일 안에서 읽는다) */
  exifCapturedAt?: string
}

/** 앱 안 카메라 한 종류. 사진첩에서 고르는 길은 만들지 않는다(M 요건) */
export interface CapturePort {
  readonly kind: 'native' | 'web'
  capture(): Promise<RawCapture>
}

/** 사용자가 카메라를 닫았을 때 */
export class CaptureCancelledError extends Error {
  constructor() {
    super('촬영을 취소했어요')
    this.name = 'CaptureCancelledError'
  }
}

/** 카메라를 쓸 수 없을 때(권한 거절·기기 없음) */
export class CaptureUnavailableError extends Error {
  constructor(message = '카메라를 쓸 수 없어요') {
    super(message)
    this.name = 'CaptureUnavailableError'
  }
}

/** 그림 한 장을 읽고 줄여서 JPEG 로 내보내는 일. 브라우저 구현은 canvasCodec.ts */
export interface DecodedImage {
  width: number
  height: number
  /** 긴 변을 maxEdge 이하로 줄여 JPEG 로 만든다 */
  render(maxEdge: number, quality: number): Promise<Blob>
  dispose(): void
}

export interface ImageCodec {
  decode(blob: Blob): Promise<DecodedImage>
}

/** 올리기 직전의 사진. 이 blob 을 그대로 올리고, 지문값도 이 blob 으로 계산한 값이다 */
export interface ProcessedPhoto {
  blob: Blob
  /** SHA-256 16진수 64자 */
  clientHash: string
  /** 한국 시간 +09:00 을 붙인 촬영 시각. 사진에서 읽지 못하면 없음 */
  capturedAt?: string
  width: number
  height: number
  byteLength: number
}

export const PHOTO_LIMITS = {
  /** 긴 변 최대 픽셀 */
  maxEdge: 2560,
  /** 2MB 안팎 */
  targetBytes: 2 * 1024 * 1024,
  /** 품질을 낮춰 가며 다시 만드는 순서(처음 + 최대 2회) */
  qualities: [0.85, 0.7, 0.55] as const,
  /** 한 공간 최대 사진 수 */
  perSpace: 5,
} as const
