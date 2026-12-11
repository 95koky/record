import { Preferences } from '@capacitor/preferences'

const KEY = 'bangjeung.session'

export interface StoredSession {
  token: string
  /** 만료 시각(밀리초) */
  expiresAt: number
  memberId: string
}

/** 앱의 서비스 로그인 정보를 기기에 보관한다(D-17: Preferences. 암호화 저장소는 후속) */
export async function saveSession(session: StoredSession): Promise<void> {
  await Preferences.set({ key: KEY, value: JSON.stringify(session) })
}

export async function loadSession(now = Date.now()): Promise<StoredSession | null> {
  const { value } = await Preferences.get({ key: KEY })
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as Partial<StoredSession>
    if (typeof parsed.token !== 'string' || typeof parsed.expiresAt !== 'number' || typeof parsed.memberId !== 'string') {
      await clearSession()
      return null
    }
    if (parsed.expiresAt <= now) {
      await clearSession()
      return null
    }
    return parsed as StoredSession
  } catch {
    await clearSession()
    return null
  }
}

export async function clearSession(): Promise<void> {
  await Preferences.remove({ key: KEY })
}
