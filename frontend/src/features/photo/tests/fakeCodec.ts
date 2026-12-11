import type { DecodedImage, ImageCodec } from '@/features/photo'

/** 그림을 실제로 다시 그리지 않는 시험용 변환기. render 가 돌려줄 바이트를 시험이 정한다 */
export function fakeCodec(
  produce: (maxEdge: number, quality: number) => Uint8Array,
  size = { width: 4000, height: 3000 },
): ImageCodec & { renders: Array<{ maxEdge: number; quality: number }>; disposed: () => boolean } {
  const renders: Array<{ maxEdge: number; quality: number }> = []
  let disposed = false
  return {
    renders,
    disposed: () => disposed,
    async decode(): Promise<DecodedImage> {
      return {
        ...size,
        async render(maxEdge, quality) {
          renders.push({ maxEdge, quality })
          return new Blob([produce(maxEdge, quality).slice().buffer], { type: 'image/jpeg' })
        },
        dispose() {
          disposed = true
        },
      }
    },
  }
}
