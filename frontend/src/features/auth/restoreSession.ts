import { recordLateService } from '@/services/api/recordLateService'
import { useAuthStore } from '@/store'
import { useDraftStore } from '@/store/draftStore'
import { clearSession, loadSession } from './tokenStorage'

/**
 * 보관된 로그인 정보로 앱을 다시 열면 로그인 응답(draftRecordId)을 거치지 않는다.
 * 그래서 확정하지 않은 입주 기록(초안)이 서버에 있으면 내 기록 목록에서 찾아 이어 하기 대상으로 잡는다(TC-15).
 * 실패해도 앱 시작을 막지 않는다. 초안 이어 하기만 그 자리에서 입주 정보 화면으로 안내된다.
 */
export async function resumeDraftFromServer(): Promise<void> {
  const { records } = await recordLateService.getMyRecords()
  const draft = records.find((record) => !record.moveInConfirmedAt)
  if (draft) {
    // 진행판 머리의 주소·입주일 칩을 새로 열어도 채우도록 목록의 집 정보도 함께 둔다(BR-05)
    useDraftStore.getState().resumeRecord(draft.recordId, {
      address: draft.address,
      addressDetail: draft.addressDetail,
      moveInDate: draft.moveInDate,
      moveOutDate: draft.moveOutDate ?? null,
    })
  }
}

/** 앱을 열 때 기기에 보관된 로그인 정보가 아직 살아 있으면 되살린다. 화면을 그리기 전에 한 번 부른다 */
export async function restoreSession(): Promise<boolean> {
  const session = await loadSession()
  if (!session) return false
  useAuthStore.getState().setToken(session.token)
  await resumeDraftFromServer().catch(() => undefined)
  return true
}

/**
 * 로그인 정보가 비워지면(로그아웃·401 만료) 기기에 보관된 것도 함께 지운다. 안 지우면 다음에 앱을 열 때
 * 죽은 토큰을 되살려 같은 401 을 다시 겪는다. 임차인 앱 진입점에서만 한 번 붙인다(임대인 번들에는 넣지 않음).
 */
export function syncStoredSessionWithAuth(): () => void {
  return useAuthStore.subscribe((state, previous) => {
    if (previous.isAuthenticated && !state.isAuthenticated) void clearSession().catch(() => undefined)
  })
}
