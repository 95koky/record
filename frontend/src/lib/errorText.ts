import type { ApiFailure } from '@/types/api'

/** 임차인 앱 화면에서 오류를 한 줄로 알릴 때의 문장(부록 B-4). 기본은 서버가 준 문장 */
export function failureText(failure: ApiFailure): string {
  switch (failure.code) {
    case 'LANDLORD_ALREADY_RESPONDED':
      return '집주인이 이미 응답해서 링크를 바꿀 수 없어요'
    case 'RECORD_NOT_CONFIRMED':
      return '입주 기록을 확정한 뒤에 보낼 수 있어요'
    case 'CONFIRM_REQUIREMENTS_UNMET':
      return '아직 찍지 않은 곳이 있어요. 빠진 곳을 먼저 채워 주세요'
    case 'MOVE_OUT_NOT_CONFIRMED':
      return '퇴거 기록을 확정한 뒤에 비교할 수 있어요'
    case 'NETWORK_ERROR':
      return '인터넷 연결을 확인하고 다시 시도해 주세요'
    default:
      return failure.message
  }
}
