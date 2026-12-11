import type { ApiFailure } from '@/types/api'

/** 오류 코드를 사용자가 읽는 안내로 바꾼다(부록 B-4). 서버 message 가 있으면 그 문장을 우선한다 */
export function failureMessage(failure: ApiFailure): string {
  switch (failure.code) {
    case 'NETWORK_ERROR':
      return '인터넷 연결을 확인하고 다시 시도해 주세요'
    case 'UNAUTHENTICATED':
      return '로그인이 끝났어요. 다시 로그인해 주세요'
    case 'RECORD_LOCKED':
      return '확정된 기록은 바꿀 수 없어요'
    case 'SPACE_PHOTO_LIMIT_EXCEEDED':
      return '이 공간은 5장까지 남길 수 있어요'
    case 'UNSUPPORTED_FILE_TYPE':
      return '사진 파일만 올릴 수 있어요'
    case 'PHOTO_HAS_LOCATION':
      return '위치 정보가 든 사진은 올릴 수 없어요. 앱 카메라로 다시 찍어 주세요'
    case 'PHOTO_STORE_FAILED':
    case 'DEPENDENCY_UNAVAILABLE':
    case 'IDP_UNAVAILABLE':
      return '잠시 문제가 생겼어요. 조금 뒤에 다시 시도해 주세요'
    case 'KAKAO_AUTH_FAILED':
      return '로그인해야 기록을 시작할 수 있어요'
    case 'CONSENT_REQUIRED':
      return '동의 항목을 모두 확인해 주세요'
    case 'UNDER_AGE_14':
      return '만 14세 이상만 쓸 수 있어요'
    case 'SPACE_STATUS_NOT_ALLOWED':
      return '이 공간은 해당 없음으로 둘 수 없어요'
    case 'VALIDATION_FAILED':
      return failure.message || '입력한 내용을 다시 확인해 주세요'
    default:
      return failure.message || '잠시 뒤에 다시 시도해 주세요'
  }
}
