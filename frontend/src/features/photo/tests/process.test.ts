import { describe, expect, it } from 'vitest'
import { captureAndProcess, hasExifSegment, hasGpsTag, processPhoto, sha256Hex } from '@/features/photo'
import { buildJpeg } from './buildJpeg'
import { fakeCapturePort } from './fakeCapturePort'
import { fakeCodec } from './fakeCodec'

const withGps = () => buildJpeg({ gps: true, capturedAt: '2026:12:08 14:02:11', bodySize: 500 })
const asBlob = (bytes: Uint8Array) => new Blob([bytes.slice().buffer], { type: 'image/jpeg' })

describe('processPhoto', () => {
  it('원본에서 촬영 시각을 읽고, 위치값 없는 파일과 그 파일의 지문값을 돌려준다', async () => {
    const codec = fakeCodec(() => buildJpeg({ bodySize: 300 }))
    const result = await processPhoto(asBlob(withGps()), codec)

    expect(result.capturedAt).toBe('2026-12-08T14:02:11+09:00')
    const bytes = new Uint8Array(await result.blob.arrayBuffer())
    expect(hasGpsTag(bytes)).toBe(false)
    expect(result.clientHash).toMatch(/^[a-f0-9]{64}$/)
    // 지문값은 올릴 그 파일로 계산한 값이어야 한다
    expect(result.clientHash).toBe(await sha256Hex(result.blob))
    expect(result.byteLength).toBe(result.blob.size)
    expect(codec.disposed()).toBe(true)
  })

  it('다시 그린 결과에 위치값이 새어 들어와도 잘라 낸다', async () => {
    const codec = fakeCodec(() => withGps())
    const result = await processPhoto(asBlob(withGps()), codec)
    const bytes = new Uint8Array(await result.blob.arrayBuffer())
    expect(hasGpsTag(bytes)).toBe(false)
    expect(hasExifSegment(bytes)).toBe(false)
  })

  it('긴 변 2,560 이하로 줄이고 크기가 맞으면 한 번만 그린다', async () => {
    const codec = fakeCodec(() => buildJpeg({ bodySize: 1000 }), { width: 4000, height: 3000 })
    const result = await processPhoto(asBlob(withGps()), codec)
    expect(codec.renders).toEqual([{ maxEdge: 2560, quality: 0.85 }])
    expect(result.width).toBe(2560)
    expect(result.height).toBe(1920)
  })

  it('이미 작은 사진은 키우지 않는다', async () => {
    const codec = fakeCodec(() => buildJpeg({}), { width: 1200, height: 800 })
    const result = await processPhoto(asBlob(withGps()), codec)
    expect([result.width, result.height]).toEqual([1200, 800])
  })

  it('2MB 를 넘으면 품질을 낮춰 최대 3번까지 다시 그린다', async () => {
    const big = (bytes: number) => buildJpeg({ bodySize: bytes })
    const codec = fakeCodec((_, quality) => (quality > 0.6 ? big(2.5 * 1024 * 1024) : big(1.5 * 1024 * 1024)))
    const result = await processPhoto(asBlob(withGps()), codec)
    expect(codec.renders.map((r) => r.quality)).toEqual([0.85, 0.7, 0.55])
    expect(result.byteLength).toBeLessThanOrEqual(2 * 1024 * 1024)
  })

  it('끝내 2MB 를 넘어도 3번에서 멈춘다', async () => {
    const codec = fakeCodec(() => buildJpeg({ bodySize: 2.5 * 1024 * 1024 }))
    await processPhoto(asBlob(withGps()), codec)
    expect(codec.renders).toHaveLength(3)
  })

  it('원본에 촬영 시각이 없으면 카메라가 알려 준 값을 쓴다', async () => {
    const codec = fakeCodec(() => buildJpeg({}))
    const result = await processPhoto(asBlob(buildJpeg({ gps: true })), codec, {
      fallbackCapturedAt: '2026-12-08T10:00:00+09:00',
    })
    expect(result.capturedAt).toBe('2026-12-08T10:00:00+09:00')
  })

  it('둘 다 없으면 촬영 시각은 비워 둔다', async () => {
    const codec = fakeCodec(() => buildJpeg({}))
    const result = await processPhoto(asBlob(buildJpeg({})), codec)
    expect(result.capturedAt).toBeUndefined()
  })
})

describe('sha256Hex', () => {
  it('알려진 값과 같다', async () => {
    expect(await sha256Hex(new Blob(['abc']))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('captureAndProcess', () => {
  it('카메라 → 처리까지 이어 주고 카메라가 알려 준 시각을 보조로 쓴다', async () => {
    const port = fakeCapturePort([
      { blob: asBlob(buildJpeg({ gps: true })), exifCapturedAt: '2026-12-08T09:00:00+09:00' },
    ])
    const result = await captureAndProcess(port, fakeCodec(() => buildJpeg({})))
    expect(result.capturedAt).toBe('2026-12-08T09:00:00+09:00')
    expect(port.taken()).toBe(1)
  })

  it('촬영을 취소하면 취소 오류가 그대로 올라온다', async () => {
    const port = fakeCapturePort([])
    await expect(captureAndProcess(port, fakeCodec(() => buildJpeg({})))).rejects.toMatchObject({
      name: 'CaptureCancelledError',
    })
  })
})
