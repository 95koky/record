/** JPEG 안의 메타데이터(EXIF) 읽기와 지우기. 외부 라이브러리 없이 바이트를 직접 본다 */

const SOS = 0xffda
const APP1 = 0xffe1
const APP13 = 0xffed
const COM = 0xfffe

const TAG_EXIF_IFD = 0x8769
const TAG_GPS_IFD = 0x8825
const TAG_DATE_TIME_ORIGINAL = 0x9003
const TYPE_ASCII = 2

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8
}

interface Segment {
  marker: number
  /** 마커 2바이트를 뺀 본문 시작 */
  start: number
  /** 본문 끝(길이 2바이트 포함) */
  end: number
}

/** SOS(본문 시작) 앞까지의 구간을 차례로 돌려준다 */
function* segments(bytes: Uint8Array): Generator<Segment> {
  if (!isJpeg(bytes)) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let pos = 2
  while (pos + 4 <= bytes.length) {
    if (bytes[pos] !== 0xff) return
    const marker = view.getUint16(pos)
    if (marker === SOS) return
    // 길이가 없는 마커(RSTn, TEM, 0xFF 채움)
    if (marker === 0xff01 || (marker >= 0xffd0 && marker <= 0xffd7)) {
      pos += 2
      continue
    }
    const length = view.getUint16(pos + 2)
    if (length < 2 || pos + 2 + length > bytes.length) return
    yield { marker, start: pos + 4, end: pos + 2 + length }
    pos += 2 + length
  }
}

const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00] // "Exif\0\0"

function findExifTiff(bytes: Uint8Array): { view: DataView; base: number; little: boolean } | null {
  for (const seg of segments(bytes)) {
    if (seg.marker !== APP1) continue
    if (seg.end - seg.start < EXIF_HEADER.length + 8) continue
    if (!EXIF_HEADER.every((byte, i) => bytes[seg.start + i] === byte)) continue
    const base = seg.start + EXIF_HEADER.length
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const order = view.getUint16(base)
    if (order !== 0x4949 && order !== 0x4d4d) continue
    const little = order === 0x4949
    if (view.getUint16(base + 2, little) !== 0x002a) continue
    return { view, base, little }
  }
  return null
}

interface IfdEntry {
  tag: number
  type: number
  count: number
  /** 값(또는 값 위치)이 적힌 칸의 위치 */
  valueOffset: number
}

function readIfd(view: DataView, base: number, little: boolean, ifdOffset: number): IfdEntry[] {
  const start = base + ifdOffset
  if (start + 2 > view.byteLength) return []
  const count = view.getUint16(start, little)
  const entries: IfdEntry[] = []
  for (let i = 0; i < count; i++) {
    const at = start + 2 + i * 12
    if (at + 12 > view.byteLength) break
    entries.push({
      tag: view.getUint16(at, little),
      type: view.getUint16(at + 2, little),
      count: view.getUint32(at + 4, little),
      valueOffset: at + 8,
    })
  }
  return entries
}

/** 사진에 위치값(GPS 정보 묶음)이 들어 있는지 */
export function hasGpsTag(bytes: Uint8Array): boolean {
  const tiff = findExifTiff(bytes)
  if (!tiff) return false
  const ifd0 = tiff.view.getUint32(tiff.base + 4, tiff.little)
  return readIfd(tiff.view, tiff.base, tiff.little, ifd0).some((entry) => entry.tag === TAG_GPS_IFD)
}

/** 사진 파일 안에 EXIF 구간이 남아 있는지(지운 뒤 확인용) */
export function hasExifSegment(bytes: Uint8Array): boolean {
  for (const seg of segments(bytes)) {
    if (seg.marker === APP1 && EXIF_HEADER.every((byte, i) => bytes[seg.start + i] === byte)) return true
  }
  return false
}

const DATE_PATTERN = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/

/** "2026:12:08 14:02:11" -> "2026-12-08T14:02:11+09:00". 시간대 표시가 없는 값이라 한국 시간을 붙인다 */
export function toKoreanIso(exifDate: string): string | undefined {
  const match = DATE_PATTERN.exec(exifDate.trim())
  if (!match) return undefined
  const [, y, mo, d, h, mi, s] = match
  if (y === '0000') return undefined
  return `${y}-${mo}-${d}T${h}:${mi}:${s}+09:00`
}

/** 줄이기 전 원본에서 촬영 시각(DateTimeOriginal)을 읽는다. 없으면 undefined */
export function readCapturedAt(bytes: Uint8Array): string | undefined {
  const tiff = findExifTiff(bytes)
  if (!tiff) return undefined
  const { view, base, little } = tiff
  const ifd0 = view.getUint32(base + 4, little)
  const exifPointer = readIfd(view, base, little, ifd0).find((entry) => entry.tag === TAG_EXIF_IFD)
  if (!exifPointer) return undefined
  const exifIfd = view.getUint32(exifPointer.valueOffset, little)
  const entry = readIfd(view, base, little, exifIfd).find((e) => e.tag === TAG_DATE_TIME_ORIGINAL)
  if (!entry || entry.type !== TYPE_ASCII || entry.count < 19) return undefined
  const valueAt = base + view.getUint32(entry.valueOffset, little)
  if (valueAt + entry.count > view.byteLength) return undefined
  let text = ''
  for (let i = 0; i < entry.count; i++) {
    const code = view.getUint8(valueAt + i)
    if (code === 0) break
    text += String.fromCharCode(code)
  }
  return toKoreanIso(text)
}

/** JPEG 에서 EXIF(APP1)·편집 도구 정보(APP13)·주석(COM) 구간을 잘라 낸다. 그림 데이터는 그대로 둔다 */
export function stripMetadata(bytes: Uint8Array): Uint8Array {
  if (!isJpeg(bytes)) return bytes
  const keep: Array<[number, number]> = [[0, 2]]
  let cursor = 2
  for (const seg of segments(bytes)) {
    const segStart = seg.start - 4
    if (seg.marker === APP1 || seg.marker === APP13 || seg.marker === COM) {
      cursor = seg.end
      continue
    }
    keep.push([segStart, seg.end])
    cursor = seg.end
  }
  keep.push([cursor, bytes.length])
  const total = keep.reduce((sum, [from, to]) => sum + (to - from), 0)
  const out = new Uint8Array(total)
  let at = 0
  for (const [from, to] of keep) {
    out.set(bytes.subarray(from, to), at)
    at += to - from
  }
  return out
}
