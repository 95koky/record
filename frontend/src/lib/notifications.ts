import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Preferences } from '@capacitor/preferences'

/** 퇴거 알림 4건의 고정 번호. 같은 날짜는 항상 같은 번호라 다시 예약해도 겹치지 않는다(부록 B-5) */
export const ALERT_IDS = { MONTH_BEFORE: 41001, TWO_WEEKS_BEFORE: 41002, MOVE_OUT_DAY: 41003, ADDITION_LAST_DAY: 41004 } as const

const ENABLED_KEY = 'moveOutAlertEnabled'
const DATES_KEY = 'moveOutAlertDates'
const ALERT_HOUR = 9

export interface AlertItem {
  id: number
  title: string
  body: string
  at: Date
}

const TEXT = {
  [ALERT_IDS.MONTH_BEFORE]: '퇴거가 한 달 남았어요. 입주 기록을 꺼내 보고, 퇴거 날 같은 자리에서 찍어 두세요.',
  [ALERT_IDS.TWO_WEEKS_BEFORE]: '퇴거가 2주 남았어요. 퇴거 날 같은 자리에서 찍을 준비를 해 두세요.',
  [ALERT_IDS.MOVE_OUT_DAY]: '오늘은 퇴거 날이에요. 짐을 뺀 뒤 같은 자리에서 찍어 두세요.',
  [ALERT_IDS.ADDITION_LAST_DAY]: '덧붙이기 마지막 날이에요. 살아 보니 보인 흠이 있으면 오늘까지 남길 수 있어요.',
} as const

function atNine(date: string): Date {
  // "2026-12-15" 와 "2026-12-15T00:00:00+09:00" 둘 다 받는다(앞 10자가 한국 날짜)
  const [year, month, day] = date.slice(0, 10).split('-').map(Number)
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, ALERT_HOUR, 0, 0, 0)
}

/**
 * 예약할 알림 목록을 만든다. 서버가 준 퇴거 알림 날짜(한 달 전·2주 전·당일)와 덧붙이기 마지막 날 중
 * 아직 오지 않은 것만 남긴다. 세 날짜는 이른 날부터 순서대로 한 달 전·2주 전·당일로 본다.
 */
export function buildAlertPlan(moveOutAlertDates: string[], additionDeadline: string | undefined, now: Date): AlertItem[] {
  const sorted = [...moveOutAlertDates].sort()
  const ids = [ALERT_IDS.MONTH_BEFORE, ALERT_IDS.TWO_WEEKS_BEFORE, ALERT_IDS.MOVE_OUT_DAY]
  const items: AlertItem[] = sorted.slice(0, ids.length).map((date, index) => {
    const id = ids[index] as number
    return { id, title: '방증', body: TEXT[id as keyof typeof TEXT], at: atNine(date) }
  })
  if (additionDeadline) {
    items.push({ id: ALERT_IDS.ADDITION_LAST_DAY, title: '방증', body: TEXT[ALERT_IDS.ADDITION_LAST_DAY], at: atNine(additionDeadline) })
  }
  return items.filter((item) => item.at.getTime() > now.getTime())
}

/** 앱에서만 휴대폰 알림을 예약할 수 있다. 웹 개발 화면에서는 false */
export function canScheduleAlerts(): boolean {
  return Capacitor.isNativePlatform()
}

export async function isAlertEnabled(): Promise<boolean> {
  const { value } = await Preferences.get({ key: ENABLED_KEY })
  return value === 'true'
}

export async function setAlertEnabled(enabled: boolean): Promise<void> {
  await Preferences.set({ key: ENABLED_KEY, value: String(enabled) })
}

/** 서버가 준 퇴거 알림 날짜를 보관한다(앱을 다시 열 때 예약을 맞추는 데 쓴다). 입주 정보 저장·예정일 변경 응답마다 부른다 */
export async function storeAlertDates(dates: string[]): Promise<void> {
  await Preferences.set({ key: DATES_KEY, value: JSON.stringify(dates) })
}

export async function loadAlertDates(): Promise<string[]> {
  const { value } = await Preferences.get({ key: DATES_KEY })
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** 알림 허락을 묻는다. 이미 허락했으면 묻지 않고 true */
export async function requestAlertPermission(): Promise<boolean> {
  const current = await LocalNotifications.checkPermissions()
  if (current.display === 'granted') return true
  const asked = await LocalNotifications.requestPermissions()
  return asked.display === 'granted'
}

const ALL_IDS = Object.values(ALERT_IDS).map((id) => ({ id }))

/** 예약을 전부 지우고 앞으로 올 것만 다시 예약한다 */
export async function rescheduleAlerts(plan: AlertItem[]): Promise<void> {
  await LocalNotifications.cancel({ notifications: ALL_IDS })
  if (plan.length === 0) return
  await LocalNotifications.schedule({
    notifications: plan.map((item) => ({ id: item.id, title: item.title, body: item.body, schedule: { at: item.at, allowWhileIdle: true } })),
  })
}

export async function cancelAlerts(): Promise<void> {
  await LocalNotifications.cancel({ notifications: ALL_IDS })
}

/** 예약 알림을 누르면 부른다. 알림에서 곧바로 퇴거 진행판으로 보내는 데 쓴다(T-15). 해제 함수를 돌려준다 */
export async function onAlertTapped(handler: () => void): Promise<() => void> {
  const handle = await LocalNotifications.addListener('localNotificationActionPerformed', handler)
  return () => {
    void handle.remove()
  }
}
