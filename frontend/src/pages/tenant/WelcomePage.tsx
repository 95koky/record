import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Icon, Note } from '@/components/common'
import { consentAll, NO_CONSENT, useKakaoLogin, type ConsentChecks } from '@/features/auth/useKakaoLogin'
import { RETENTION_CONSENT } from '@/lib/retention'
import { useAuthStore } from '@/store'
import { useDraftStore } from '@/store/draftStore'
import { PrivacySheet } from './parts'
import './capture.css'

const CHECKS: Array<{ key: keyof ConsentChecks; text: string }> = [
  { key: 'over14', text: '만 14세 이상이에요' },
  { key: 'collect', text: '입주 기록을 보관하려고 집 정보와 사진을 받는 데 동의해요' },
  { key: 'retention', text: RETENTION_CONSENT },
]

/** T-01 시작하기: 동의 3칸 확인 뒤 카카오로 로그인 */
export default function WelcomePage() {
  const navigate = useNavigate()
  const [consent, setConsent] = useState<ConsentChecks>(NO_CONSENT)
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const kakao = useKakaoLogin(consent)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const hasRecord = useDraftStore((state) => state.recordId !== null)

  // 이미 로그인된 기기(저장된 로그인 정보가 살아 있음)는 바로 이어서 한다
  useEffect(() => {
    if (isAuthenticated) navigate(hasRecord ? '/record' : '/house', { replace: true })
  }, [isAuthenticated, hasRecord, navigate])

  const ready = consentAll(consent)

  return (
    <main className="bj-page">
      <div className="tc-welcome">
        <div className="tc-logo">
          <span className="tc-mark"><Icon name="shield" /></span>
          방증
        </div>
        <h1 className="bj-h1 bj-mt32">
          입주 날 방 상태,
          <br />
          빠짐없이 남겨 두세요
        </h1>
        <p className="bj-body bj-mt12">퇴거 정산 때 꺼내 보는 입주 기록이에요.</p>
        <ul className="tc-values">
          <li className="tc-value">
            <span className="tc-value-ic"><Icon name="list" /></span>
            <div><b>빠짐없이</b><span>현관·방·욕실을 차례로 안내해요</span></div>
          </li>
          <li className="tc-value">
            <span className="tc-value-ic"><Icon name="lock" /></span>
            <div><b>잃어버리지 않게</b><span>찍는 대로 내 계정에 보관돼요</span></div>
          </li>
          <li className="tc-value">
            <span className="tc-value-ic"><Icon name="eye" /></span>
            <div><b>알렸다는 것까지</b><span>집주인이 열어 보면 기록이 남아요</span></div>
          </li>
        </ul>

        <fieldset className="tc-consent">
          <legend>시작하기 전에 확인해 주세요</legend>
          {CHECKS.map((item) => (
            <label key={item.key} className="tc-check">
              <input
                type="checkbox"
                checked={consent[item.key]}
                onChange={(event) => setConsent((current) => ({ ...current, [item.key]: event.target.checked }))}
              />
              <span>{item.text}</span>
            </label>
          ))}
        </fieldset>
        {kakao.error ? (
          <div className="bj-mt12">
            <Note tone="danger" icon="alert" live>{kakao.error}</Note>
          </div>
        ) : null}
      </div>
      <div className="bj-dock">
        <div className="bj-dock-btns">
          <Button variant="kakao" icon="msg" disabled={!ready} loading={kakao.waiting} onClick={() => void kakao.start()}>
            카카오로 시작하기
          </Button>
          <p className="bj-tiny tc-center">
            이름·전화번호는 받지 않아요 ·{' '}
            <button type="button" className="tc-linkbtn" onClick={() => setPrivacyOpen(true)}>
              개인정보 처리방침
            </button>
          </p>
        </div>
      </div>
      {privacyOpen ? <PrivacySheet onClose={() => setPrivacyOpen(false)} /> : null}
    </main>
  )
}
