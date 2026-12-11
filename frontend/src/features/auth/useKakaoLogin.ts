import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { App, type URLOpenListenerEvent } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { getRuntimeConfig } from '@/config/runtime'
import { externalNavigation } from '@/lib/navigation'
import { useDraftStore } from '@/store/draftStore'
import { useTenantLogin } from '@/hooks/tenant/useTenantApi'
import { failureMessage } from '@/features/capture/messages'
import { toApiFailure } from '@/services/api/errors'
import { devAuthorizationCode, devRedirectUri, isMockLogin } from '@/services/api/stubs/mockLogin'
import { POLICY_VERSION } from './policy'
import { buildKakaoAuthorizeUrl, newLoginState, nextScreenPath, parseKakaoCallback } from './kakao'

export interface ConsentChecks {
  over14: boolean
  collect: boolean
  retention: boolean
}

export const NO_CONSENT: ConsentChecks = { over14: false, collect: false, retention: false }

export function consentAll(checks: ConsentChecks): boolean {
  return checks.over14 && checks.collect && checks.retention
}

/**
 * T-01 로그인 흐름(부록 B-3): 동의 3칸 → 카카오 인가 주소 조립 → 앱 안 브라우저 → 딥링크(appUrlOpen, 1회만 처리) →
 * loginTenantWithKakao → 로그인 정보 보관 → nextScreen 으로 이동.
 */
export function useKakaoLogin(consent: ConsentChecks) {
  const navigate = useNavigate()
  const login = useTenantLogin()
  const [error, setError] = useState<string | null>(null)
  const [waiting, setWaiting] = useState(false)
  const stateRef = useRef<string | null>(null)
  const handledRef = useRef(false)
  const consentRef = useRef(consent)
  consentRef.current = consent
  const { mutateAsync } = login

  const finishWithCode = useCallback(
    async (code: string, redirectUri: string) => {
      try {
        const result = await mutateAsync({
          authorizationCode: code,
          redirectUri,
          consent: { privacyAgreed: true, over14Confirmed: true, policyVersion: POLICY_VERSION },
        })
        if (result.draftRecordId) useDraftStore.getState().resumeRecord(result.draftRecordId)
        navigate(nextScreenPath(result.nextScreen), { replace: true })
      } catch (cause) {
        setError(failureMessage(toApiFailure(cause)))
      } finally {
        setWaiting(false)
      }
    },
    [mutateAsync, navigate],
  )

  // 딥링크로 돌아오는 것을 듣는다. 같은 인가 코드를 두 번 보내지 않게 1회만 처리한다
  useEffect(() => {
    const handle = (event: URLOpenListenerEvent) => {
      if (handledRef.current) return
      const result = parseKakaoCallback(event.url, stateRef.current)
      if (result.kind === 'ignored') return
      handledRef.current = true
      stateRef.current = null
      void Browser.close().catch(() => undefined)
      if (result.kind === 'failed') {
        setWaiting(false)
        setError(failureMessage({ status: 401, code: 'KAKAO_AUTH_FAILED', message: '' }))
        return
      }
      void finishWithCode(result.code, getRuntimeConfig().KAKAO_APP_REDIRECT_URI)
    }
    const listener = App.addListener('appUrlOpen', handle)
    return () => {
      void listener.then((handleToRemove) => handleToRemove.remove())
    }
  }, [finishWithCode])

  const start = useCallback(async () => {
    setError(null)
    if (!consentAll(consentRef.current)) {
      setError(failureMessage({ status: 400, code: 'CONSENT_REQUIRED', message: '' }))
      return
    }
    if (isMockLogin()) {
      // 카카오 크리덴셜이 없는 Mock 개발 환경: 카카오 화면을 건너뛰고 Mock 서버의 로그인 응답을 받는다
      setWaiting(true)
      await finishWithCode(devAuthorizationCode(), devRedirectUri())
      return
    }
    const config = getRuntimeConfig()
    if (!config.KAKAO_CLIENT_ID || !config.KAKAO_APP_REDIRECT_URI) {
      // 카카오 크리덴셜이 아직 없는 개발 환경. 인가 주소를 만들 수 없으니 사용자에게 사실대로 알린다
      setError('아직 로그인을 쓸 수 없는 환경이에요. 개발팀에 알려 주세요')
      return
    }
    handledRef.current = false
    stateRef.current = newLoginState()
    setWaiting(true)
    const url = buildKakaoAuthorizeUrl(
      { clientId: config.KAKAO_CLIENT_ID, redirectUri: config.KAKAO_APP_REDIRECT_URI },
      stateRef.current,
    )
    if (Capacitor.isNativePlatform()) await Browser.open({ url })
    else externalNavigation.go(url)
  }, [])

  return { start, error, waiting: waiting || login.isPending, clearError: () => setError(null) }
}
