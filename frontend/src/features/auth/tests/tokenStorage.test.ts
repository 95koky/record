import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void store.set(key, value),
    remove: async ({ key }: { key: string }) => void store.delete(key),
  },
}))

import { clearSession, loadSession, saveSession } from '../tokenStorage'

describe('tokenStorage', () => {
  beforeEach(() => store.clear())

  it('저장한 로그인 정보를 다시 읽는다', async () => {
    await saveSession({ token: 't', memberId: 'm', expiresAt: 2000 })
    expect(await loadSession(1000)).toEqual({ token: 't', memberId: 'm', expiresAt: 2000 })
  })
  it('만료됐으면 지우고 null', async () => {
    await saveSession({ token: 't', memberId: 'm', expiresAt: 500 })
    expect(await loadSession(1000)).toBeNull()
    expect(store.size).toBe(0)
  })
  it('깨진 값이면 지우고 null', async () => {
    store.set('bangjeung.session', '{깨짐')
    expect(await loadSession(1000)).toBeNull()
    expect(store.size).toBe(0)
  })
  it('clearSession 은 로그아웃 때 쓴다', async () => {
    await saveSession({ token: 't', memberId: 'm', expiresAt: 2000 })
    await clearSession()
    expect(await loadSession(1000)).toBeNull()
  })
})
