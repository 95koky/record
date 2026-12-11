import { CaptureCancelledError, type CapturePort, type RawCapture } from '@/features/photo'

/** 시험용 카메라. 준비해 둔 사진을 차례로 돌려주고, 다 쓰면 촬영 취소로 응답한다 */
export function fakeCapturePort(shots: RawCapture[]): CapturePort & { taken: () => number } {
  let index = 0
  return {
    kind: 'native',
    taken: () => index,
    async capture() {
      const shot = shots[index]
      if (!shot) throw new CaptureCancelledError()
      index += 1
      return shot
    },
  }
}
