import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void store.set(key, value),
    remove: async ({ key }: { key: string }) => void store.delete(key),
  },
}))
const getMyRecords = vi.fn()
vi.mock('@/services/api/recordLateService', () => ({
  recordLateService: { getMyRecords: () => getMyRecords() },
}))

import { useAuthStore } from '@/store'
import { useDraftStore } from '@/store/draftStore'
import { restoreSession, syncStoredSessionWithAuth } from '../restoreSession'
import { loadSession, saveSession } from '../tokenStorage'

const DRAFT = '00000000-0000-4000-8000-000000000201'
const CONFIRMED = '00000000-0000-4000-8000-000000000202'

describe('restoreSession', () => {
  beforeEach(() => {
    store.clear()
    getMyRecords.mockReset()
    useAuthStore.getState().clearAuth()
    useDraftStore.getState().reset()
  })

  it('보관된 로그인이 없으면 아무것도 부르지 않는다', async () => {
    expect(await restoreSession()).toBe(false)
    expect(getMyRecords).not.toHaveBeenCalled()
  })

  it('로그인을 되살리고 확정 전 기록을 초안으로 잡는다', async () => {
    await saveSession({ token: 't', memberId: 'm', expiresAt: Date.now() + 60_000 })
    getMyRecords.mockResolvedValue({
      records: [{ recordId: CONFIRMED, moveInConfirmedAt: '2026-12-06T09:30:00+09:00' }, { recordId: DRAFT }],
    })
    expect(await restoreSession()).toBe(true)
    expect(useAuthStore.getState().token).toBe('t')
    expect(useDraftStore.getState().recordId).toBe(DRAFT)
  })

  it('초안을 잡을 때 목록의 주소·입주일도 함께 둔다(진행판 머리용)', async () => {
    await saveSession({ token: 't', memberId: 'm', expiresAt: Date.now() + 60_000 })
    getMyRecords.mockResolvedValue({
      records: [{ recordId: DRAFT, address: '서울시 관악구', addressDetail: '101동 302호', moveInDate: '2026-12-08', moveOutDate: null }],
    })
    await restoreSession()
    expect(useDraftStore.getState().house).toEqual({
      address: '서울시 관악구',
      addressDetail: '101동 302호',
      moveInDate: '2026-12-08',
      moveOutDate: null,
    })
  })

  it('확정된 기록뿐이면 초안을 잡지 않는다', async () => {
    await saveSession({ token: 't', memberId: 'm', expiresAt: Date.now() + 60_000 })
    getMyRecords.mockResolvedValue({ records: [{ recordId: CONFIRMED, moveInConfirmedAt: '2026-12-06T09:30:00+09:00' }] })
    await restoreSession()
    expect(useDraftStore.getState().recordId).toBeNull()
  })

  it('목록을 못 가져와도 로그인 복원은 성공한다', async () => {
    await saveSession({ token: 't', memberId: 'm', expiresAt: Date.now() + 60_000 })
    getMyRecords.mockRejectedValue(new Error('network'))
    expect(await restoreSession()).toBe(true)
    expect(useDraftStore.getState().recordId).toBeNull()
  })

  it('로그인 정보가 비워지면(401·로그아웃) 기기에 보관된 것도 지운다', async () => {
    await saveSession({ token: 't', memberId: 'm', expiresAt: Date.now() + 60_000 })
    const stop = syncStoredSessionWithAuth()
    useAuthStore.getState().setToken('t')
    useAuthStore.getState().clearAuth()
    await vi.waitFor(async () => expect(await loadSession()).toBeNull())
    stop()
  })
})
