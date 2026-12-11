import { Share } from '@capacitor/share'

export type ShareChannel = 'KAKAOTALK' | 'SMS' | 'OTHER'

export interface ShareOutcome {
  /** 공유창을 열어 보냈는지(안 열리고 글만 복사한 경우 false) */
  opened: boolean
  /** 글을 클립보드에 복사해 두었는지 */
  copied: boolean
  channel: ShareChannel
}

function guessChannel(activityType: string | undefined): ShareChannel {
  const value = (activityType ?? '').toLowerCase()
  if (value.includes('kakao')) return 'KAKAOTALK'
  if (value.includes('sms') || value.includes('mms') || value.includes('messaging') || value.includes('message')) return 'SMS'
  return 'OTHER'
}

/**
 * 휴대폰 공유창으로 글을 보낸다(O-02). 공유창이 없는 환경(PC 브라우저)에서는 글을 복사해 두고 알려 준다.
 * 공유창이 닫혀야 돌아오며, 실제로 보냈는지는 알 수 없으므로 호출한 쪽이 "보내셨나요?"를 묻는다.
 */
export async function shareText(text: string, dialogTitle: string): Promise<ShareOutcome> {
  const support = await Share.canShare()
  if (support.value) {
    const result = await Share.share({ text, dialogTitle })
    return { opened: true, copied: false, channel: guessChannel(result.activityType) }
  }
  await navigator.clipboard.writeText(text)
  return { opened: false, copied: true, channel: 'OTHER' }
}
