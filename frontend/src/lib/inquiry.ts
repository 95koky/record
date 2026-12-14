import { getRuntimeConfig } from '@/config/runtime'

/** 문의 창구가 정해지기 전까지 문의하기를 눌렀을 때 보여 주는 안내. dev-plan A-04 */
export const INQUIRY_NOTICE = '문의 창구를 준비하고 있어요'

/**
 * 문의하기를 눌렀을 때 보여 줄 문장. 문의 창구(INQUIRY_CONTACT, 공개 이메일 주소나 채널 주소)가 설정돼 있으면
 * 그 주소를 알리고, 없으면 준비 중 안내를 보여 준다. 주소는 .env 에서 코드 수정 없이 바꾼다.
 */
export function inquiryMessage(): string {
  const contact = getRuntimeConfig().INQUIRY_CONTACT.trim()
  return contact ? `문의는 ${contact} 로 보내 주세요` : INQUIRY_NOTICE
}
