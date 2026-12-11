/**
 * 흠 건수를 세는 기준은 이 파일 하나다.
 * 기준: "흠 있음으로 표시한 공간의 가까이 사진 수".
 * 흠 없음·해당 없음·아직 고르지 않은 공간에 가까이 사진이 남아 있어도 흠으로 세지 않는다.
 * 흠 있음인데 가까이 사진이 아직 없는 공간은 1건으로 센다(서버와 같은 규칙. 0건으로 세면 표시한 흠이 사라져 보임).
 * 임대인 웹(Capacitor 금지)에서도 쓰므로 이 파일은 앱 전용 코드를 가져오지 않는다.
 */

interface SpaceLike<P> {
  status?: string | null
  photos: readonly P[]
}

interface PhotoLike {
  shotType: string
}

/** 한 공간에서 흠으로 세는 사진(가까이 사진). 공간이 흠 있음이 아니면 비어 있다 */
export function flawPhotos<P extends PhotoLike>(space: SpaceLike<P> | null | undefined): P[] {
  if (!space || space.status !== 'DEFECT') return []
  return space.photos.filter((photo) => photo.shotType === 'CLOSE')
}

/** 한 공간의 흠 건수 */
export function flawCountOf(space: SpaceLike<PhotoLike> | null | undefined): number {
  if (!space || space.status !== 'DEFECT') return 0
  return Math.max(1, flawPhotos(space).length)
}

/** 여러 공간의 흠 건수 합계 */
export const totalFlawCount = (spaces: Iterable<SpaceLike<PhotoLike> | null | undefined>): number => {
  let sum = 0
  for (const space of spaces) sum += flawCountOf(space)
  return sum
}
