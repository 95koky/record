import type { DecodedImage, ImageCodec } from './types'

function createCanvas(width: number, height: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function canvasToJpeg(canvas: HTMLCanvasElement | OffscreenCanvas, quality: number): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/jpeg', quality })
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('사진을 만들지 못했어요'))),
      'image/jpeg',
      quality,
    )
  })
}

/** 브라우저의 createImageBitmap + Canvas 로 읽고 줄인다. 이 길을 거치면 EXIF 위치값이 빠진다(B-2의 3단계) */
export const browserImageCodec: ImageCodec = {
  async decode(blob: Blob): Promise<DecodedImage> {
    // 사진이 누워 찍힌 방향 값은 여기서 한 번만 적용한다(두 번 회전 방지)
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' })
    return {
      width: bitmap.width,
      height: bitmap.height,
      async render(maxEdge: number, quality: number): Promise<Blob> {
        const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
        const width = Math.max(1, Math.round(bitmap.width * scale))
        const height = Math.max(1, Math.round(bitmap.height * scale))
        const canvas = createCanvas(width, height)
        const context = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
        if (!context) throw new Error('사진을 만들지 못했어요')
        // 투명한 그림(PNG)은 JPEG 로 바꿀 때 검게 되지 않게 흰 바탕을 깐다
        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, width, height)
        context.drawImage(bitmap, 0, 0, width, height)
        return canvasToJpeg(canvas, quality)
      },
      dispose: () => bitmap.close(),
    }
  },
}
