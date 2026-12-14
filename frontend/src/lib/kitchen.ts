import type { RecordSchemas } from '@/types/api'

type RecordSummary = RecordSchemas['RecordSummary']

/**
 * 입주 때 주방을 "주방 없음"으로 확정했는지.
 * 확정된 입주 기록에서 필수 공간인 주방이 채워지는 길은 사진 또는 "주방 없음" 두 가지뿐이므로,
 * 주방 줄은 있는데 입주 사진이 한 장도 없으면 "주방 없음"으로 본다.
 * (모아 보기의 status 는 퇴거 상태로 덮일 수 있어 입주 상태를 가리키지 않는다)
 */
export function kitchenAbsentAtMoveIn(record: Pick<RecordSummary, 'moveInConfirmedAt' | 'spaces'> | undefined): boolean {
  if (!record?.moveInConfirmedAt) return false
  const kitchen = record.spaces.find((space) => space.spaceCode === 'KITCHEN')
  if (!kitchen) return false
  return !kitchen.photos.some((photo) => photo.phase === 'MOVE_IN')
}
