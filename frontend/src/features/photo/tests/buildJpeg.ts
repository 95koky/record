/** 시험용 JPEG 바이트를 코드로 만든다(사진 파일을 저장소에 두지 않음). 그림 본문은 흉내만 낸다 */

interface BuildOptions {
  gps?: boolean
  capturedAt?: string // "2026:12:08 14:02:11"
  comment?: string
  /** 그림 본문 바이트 수 */
  bodySize?: number
}

function u16(value: number, little: boolean): number[] {
  return little ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff]
}
function u32(value: number, little: boolean): number[] {
  return little
    ? [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >>> 24) & 0xff]
    : [(value >>> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}
function entry(tag: number, type: number, count: number, value: number[], little: boolean): number[] {
  const padded = [...value, 0, 0, 0, 0].slice(0, 4)
  return [...u16(tag, little), ...u16(type, little), ...u32(count, little), ...padded]
}

export function buildExif(options: BuildOptions, little = true): number[] {
  // 배치: TIFF 머리(8) | IFD0 | ExifIFD | GPS IFD | 날짜 글자
  const ifd0Entries = 1 + (options.gps ? 1 : 0) + (options.capturedAt ? 1 : 0)
  const ifd0Size = 2 + ifd0Entries * 12 + 4
  const exifIfdOffset = 8 + ifd0Size
  const exifIfdSize = options.capturedAt ? 2 + 12 + 4 : 0
  const gpsIfdOffset = exifIfdOffset + exifIfdSize
  const gpsIfdSize = options.gps ? 2 + 12 + 4 : 0
  const dateOffset = gpsIfdOffset + gpsIfdSize

  const tiff: number[] = [...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(0x2a, little), ...u32(8, little)]
  const ifd0: number[] = [...u16(ifd0Entries, little)]
  // IFD0 첫 칸: 방향(Orientation) 1
  ifd0.push(...entry(0x0112, 3, 1, u16(1, little), little))
  if (options.capturedAt) ifd0.push(...entry(0x8769, 4, 1, u32(exifIfdOffset, little), little))
  if (options.gps) ifd0.push(...entry(0x8825, 4, 1, u32(gpsIfdOffset, little), little))
  ifd0.push(...u32(0, little))
  tiff.push(...ifd0)

  if (options.capturedAt) {
    tiff.push(...u16(1, little), ...entry(0x9003, 2, 20, u32(dateOffset, little), little), ...u32(0, little))
  }
  if (options.gps) {
    // GPSVersionID 만 넣어도 GPS 구간이 있는 것으로 본다
    tiff.push(...u16(1, little), ...entry(0x0000, 1, 4, [2, 3, 0, 0], little), ...u32(0, little))
  }
  if (options.capturedAt) {
    for (const ch of options.capturedAt) tiff.push(ch.charCodeAt(0))
    tiff.push(0)
  }
  return [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff]
}

function segment(marker: number, body: number[]): number[] {
  return [0xff, marker, ...u16(body.length + 2, false), ...body]
}

export function buildJpeg(options: BuildOptions = {}, little = true): Uint8Array {
  const bytes: number[] = [0xff, 0xd8]
  bytes.push(...segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, 0, 1, 0, 1, 0, 0])) // JFIF
  if (options.gps || options.capturedAt) bytes.push(...segment(0xe1, buildExif(options, little)))
  if (options.comment) bytes.push(...segment(0xfe, [...options.comment].map((c) => c.charCodeAt(0))))
  bytes.push(...segment(0xdb, new Array(65).fill(8))) // 양자화 표 흉내
  bytes.push(0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 0x3f, 0) // 본문 시작
  for (let i = 0; i < (options.bodySize ?? 32); i++) bytes.push(i % 200) // 0xff 가 나오지 않게
  bytes.push(0xff, 0xd9)
  return new Uint8Array(bytes)
}
