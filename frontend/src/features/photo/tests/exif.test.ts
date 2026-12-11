import { describe, expect, it } from 'vitest'
import { hasExifSegment, hasGpsTag, readCapturedAt, stripMetadata, toKoreanIso } from '@/features/photo'
import { buildJpeg } from './buildJpeg'

describe('exif 읽기', () => {
  it('GPS 구간이 든 사진을 찾는다(리틀·빅 엔디언 모두)', () => {
    expect(hasGpsTag(buildJpeg({ gps: true }, true))).toBe(true)
    expect(hasGpsTag(buildJpeg({ gps: true }, false))).toBe(true)
  })

  it('GPS 가 없으면 false', () => {
    expect(hasGpsTag(buildJpeg({ capturedAt: '2026:12:08 14:02:11' }))).toBe(false)
    expect(hasGpsTag(buildJpeg({}))).toBe(false)
  })

  it('촬영 시각을 한국 시간(+09:00)을 붙여 읽는다', () => {
    const bytes = buildJpeg({ gps: true, capturedAt: '2026:12:08 14:02:11' })
    expect(readCapturedAt(bytes)).toBe('2026-12-08T14:02:11+09:00')
    expect(readCapturedAt(buildJpeg({ capturedAt: '2026:12:08 14:02:11' }, false))).toBe('2026-12-08T14:02:11+09:00')
  })

  it('촬영 시각이 없거나 깨진 값이면 undefined', () => {
    expect(readCapturedAt(buildJpeg({ gps: true }))).toBeUndefined()
    expect(readCapturedAt(buildJpeg({ capturedAt: '0000:00:00 00:00:00' }))).toBeUndefined()
    expect(readCapturedAt(new Uint8Array([1, 2, 3, 4]))).toBeUndefined()
    expect(toKoreanIso('가나다')).toBeUndefined()
  })

  it('잘린 파일에서도 오류 없이 false/undefined', () => {
    const full = buildJpeg({ gps: true, capturedAt: '2026:12:08 14:02:11' })
    const cut = full.slice(0, 30)
    expect(() => hasGpsTag(cut)).not.toThrow()
    expect(() => readCapturedAt(cut)).not.toThrow()
  })
})

describe('stripMetadata', () => {
  it('EXIF·주석 구간을 지우고 그림 본문은 그대로 둔다', () => {
    const original = buildJpeg({ gps: true, capturedAt: '2026:12:08 14:02:11', comment: 'secret', bodySize: 100 })
    const cleaned = stripMetadata(original)
    expect(hasGpsTag(cleaned)).toBe(false)
    expect(hasExifSegment(cleaned)).toBe(false)
    expect(readCapturedAt(cleaned)).toBeUndefined()
    expect(new TextDecoder('latin1').decode(cleaned)).not.toContain('secret')
    // 시작 표시, 본문 시작 이후 전체, 끝 표시가 남는다
    expect(Array.from(cleaned.slice(0, 2))).toEqual([0xff, 0xd8])
    expect(Array.from(cleaned.slice(-2))).toEqual([0xff, 0xd9])
    const sos = (bytes: Uint8Array) => bytes.findIndex((b, i) => b === 0xff && bytes[i + 1] === 0xda)
    expect(Array.from(cleaned.slice(sos(cleaned)))).toEqual(Array.from(original.slice(sos(original))))
  })

  it('EXIF 가 없는 사진은 같은 내용', () => {
    const plain = buildJpeg({})
    expect(Array.from(stripMetadata(plain))).toEqual(Array.from(plain))
  })

  it('JPEG 가 아니면 그대로 돌려준다', () => {
    const notJpeg = new Uint8Array([0x89, 0x50, 0x4e, 0x47])
    expect(stripMetadata(notJpeg)).toBe(notJpeg)
  })
})
