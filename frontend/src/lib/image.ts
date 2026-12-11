const MAX_EDGE = 2560

/**
 * 사진을 Canvas 에 다시 그려 JPEG 로 만든다. 이 과정에서 위치값(EXIF)이 빠진다(delivery-service uploadObjectionPhoto 설명).
 * 그림으로 읽을 수 없는 파일이면 오류를 던진다.
 */
export async function stripLocationFromImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('canvas-unavailable')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode-failed'))), 'image/jpeg', 0.85)
  })
}
