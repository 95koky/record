import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { Button, Icon, Loading, Note } from '@/components/common'
import { useKakaoLoginStart } from '@/hooks/useKakaoLoginStart'
import { toApiFailure, useLinkLanding, useRecordLoginEvent, useSharedRecord } from '@/hooks/useLandlord'
import { isWellFormedLinkToken } from '@/lib/linkToken'
import BlockedNotice from './BlockedNotice'

/**
 * L-01 링크 첫 화면(로그인 전) · L-02 열 수 없음의 진입.
 * 로그인 전에는 서버가 주는 6줄만 그린다. 집 사진·동호수는 이 화면에 오지 않는다(NFR-10).
 * 카카오에서 돌아오면 `?login=ok|fail` 이 붙는다. 읽은 즉시 주소에서 지운다.
 */
export default function LinkPage() {
  const { linkToken = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const wellFormed = isWellFormedLinkToken(linkToken)

  // 돌아온 결과는 처음 한 번만 읽고 주소에서는 바로 지운다
  const loginResult = useRef<string | null>(new URLSearchParams(location.search).get('login'))
  useEffect(() => {
    if (location.search) navigate(location.pathname, { replace: true })
    // 처음 그릴 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const returned = loginResult.current === 'ok' || loginResult.current === 'fail' ? loginResult.current : null
  const landing = useLinkLanding(linkToken, wellFormed && returned !== 'ok')
  const opened = useSharedRecord(linkToken, wellFormed && returned === 'ok')
  const loginStart = useKakaoLoginStart(linkToken)
  const loginEvent = useRecordLoginEvent(linkToken)
  const [phoneTip, setPhoneTip] = useState(false)

  const failEventSent = useRef(false)
  useEffect(() => {
    if (wellFormed && returned === 'fail' && !failEventSent.current) {
      failEventSent.current = true
      loginEvent.mutate('LOGIN_FAILED')
    }
  }, [wellFormed, returned, loginEvent])

  useEffect(() => {
    if (returned === 'ok' && opened.isSuccess) navigate(`/l/${linkToken}/record`, { replace: true })
  }, [returned, opened.isSuccess, linkToken, navigate])

  if (!wellFormed) return <BlockedNotice kind="unavailable" />

  if (returned === 'ok') {
    if (opened.isError) {
      const failure = toApiFailure(opened.error)
      if (failure.code === 'LINK_BOUND_TO_OTHER_ACCOUNT') {
        return <BlockedNotice kind="other-account" onLoginAgain={loginStart.start} loggingIn={loginStart.isPending} loginError={loginStart.isError} />
      }
      if (failure.code === 'LINK_UNAVAILABLE') return <BlockedNotice kind="unavailable" />
      return (
        <div className="bj-pad bj-mt24">
          <Note tone="danger" icon="alert" live>
            {failure.status === 401 ? '로그인이 확인되지 않았어요. 다시 로그인해 주세요' : failure.message}
          </Note>
          <div className="bj-mt16">
            <Button variant="kakao" icon="msg" loading={loginStart.isPending} onClick={loginStart.start}>
              카카오로 다시 로그인
            </Button>
          </div>
        </div>
      )
    }
    return <Loading text="기록을 여는 중이에요" />
  }

  if (landing.isPending) return <Loading />
  if (landing.isError) {
    const failure = toApiFailure(landing.error)
    if (failure.code === 'LINK_UNAVAILABLE') return <BlockedNotice kind="unavailable" />
    return (
      <div className="bj-pad bj-mt24">
        <Note tone="danger" icon="alert" live>
          {failure.message}
        </Note>
        <div className="bj-mt16">
          <Button variant="line" icon="refresh" onClick={() => void landing.refetch()}>
            다시 시도
          </Button>
        </div>
      </div>
    )
  }

  const page = landing.data
  return (
    <>
      <section className="bj-hero" aria-labelledby="link-title">
        <p className="bj-hero-from">{page.senderLabel}</p>
        <h1 className="bj-hero-title" id="link-title">
          입주 날 집 상태를
          <br />
          기록해 공유했어요
        </h1>
        <div className="bj-hero-addr">
          <Icon name="pin" />
          <span>{page.maskedAddress}<small style={{ display: 'block', opacity: 0.8, fontSize: 12 }}>동·호수는 가려져 있어요</small></span>
        </div>
      </section>
      <ul className="bj-sixlines">
        <li className="bj-sixline">
          <span className="bj-sixline-ic"><Icon name="eye" /></span>
          <p>{page.meaningNotice}</p>
        </li>
        <li className="bj-sixline">
          <span className="bj-sixline-ic"><Icon name="check" /></span>
          <p>{page.landlordNotice}</p>
        </li>
        <li className="bj-sixline">
          <span className="bj-sixline-ic"><Icon name="lock" /></span>
          <p>{page.bindingNotice}</p>
        </li>
        <li className="bj-sixline">
          <span className="bj-sixline-ic"><Icon name="info" /></span>
          <p>{page.loginGuide}</p>
        </li>
      </ul>
      <div className="bj-pad bj-mt8">
        {returned === 'fail' ? (
          <div className="bj-mt8" style={{ marginBottom: 12 }}>
            <Note tone="danger" icon="alert" live>
              로그인하지 못했어요. 다시 시도해 주세요
            </Note>
          </div>
        ) : null}
        {loginStart.isError ? (
          <div className="bj-mt8" style={{ marginBottom: 12 }}>
            <Note tone="danger" icon="alert" live>
              로그인 화면으로 이동하지 못했어요. 잠시 뒤에 다시 눌러 주세요
            </Note>
          </div>
        ) : null}
        <Button variant="kakao" icon="msg" loading={loginStart.isPending} onClick={loginStart.start}>
          카카오로 로그인하고 보기
        </Button>
        <div className="bj-mt8">
          <Button
            variant="line"
            onClick={() => {
              setPhoneTip(true)
              loginEvent.mutate('PHONE_LOGIN_CLICKED')
            }}
          >
            전화번호로 로그인
          </Button>
        </div>
        {phoneTip ? (
          <div className="bj-mt8">
            <Note tone="plain" live>
              지금은 카카오 계정으로만 볼 수 있어요
            </Note>
          </div>
        ) : null}
      </div>
      <div style={{ height: 24 }} />
    </>
  )
}

