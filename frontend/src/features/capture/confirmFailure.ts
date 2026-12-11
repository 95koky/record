import { ALL_SPACES, type SpaceCode } from './spaces'
import type { ApiFailure } from '@/types/api'

/** 확정 조건 미충족(422 CONFIRM_REQUIREMENTS_UNMET)에서 다시 올릴 공간 목록을 꺼낸다(N-04) */
export function spacesToReupload(failure: ApiFailure): SpaceCode[] {
  if (failure.code !== 'CONFIRM_REQUIREMENTS_UNMET') return []
  const raw = failure.details?.spacesToReupload
  if (!Array.isArray(raw)) return []
  return raw.filter((item): item is SpaceCode => typeof item === 'string' && (ALL_SPACES as string[]).includes(item))
}

/** 덧붙이기 마지막 날. 마감 시각은 "8일째 0시"라 그 하루 전 날짜가 마지막 날이다(1분 전으로 계산) */
export function lastAdditionDay(deadline: string): Date {
  return new Date(new Date(deadline).getTime() - 60_000)
}
