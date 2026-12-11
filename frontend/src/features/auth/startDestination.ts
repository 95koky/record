import type { RecordSchemas } from '@/types/api'
import { nextScreenPath } from './kakao'

type RecordSummary = RecordSchemas['RecordSummary']

/**
 * 앱을 열었을 때 로그인이 살아 있으면 갈 곳. 로그인 응답의 nextScreen 과 같은 기준이다.
 * 기록이 없으면 집 정보, 확정하지 않은 기록이 있으면 진행판, 그 밖에는 모아 보기.
 */
export function startDestination(records: RecordSummary[]): string {
  if (records.length === 0) return nextScreenPath('HOUSE_INFO')
  if (records.some((record) => !record.moveInConfirmedAt)) return nextScreenPath('PROGRESS_BOARD')
  return nextScreenPath('RECORD_LIST')
}
