import { externalNavigation } from '@/lib/navigation'
import { useStartLandlordLogin } from './useLandlord'

/** 임대인 카카오 로그인 시작: 이동 주소를 받아 같은 창에서 카카오로 이동한다 */
export function useKakaoLoginStart(linkToken: string) {
  const start = useStartLandlordLogin(linkToken)
  return {
    start: () => start.mutate(undefined, { onSuccess: (data) => externalNavigation.go(data.authorizeUrl) }),
    isPending: start.isPending,
    isError: start.isError,
  }
}
