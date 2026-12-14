import { useEffect, useState } from 'react'
import { Outlet } from 'react-router'
import { Chip, Icon, PrivacySheet } from '@/components/common'
import { inquiryMessage } from '@/lib/inquiry'
import { useUiStore } from '@/store'
import '@/pages/landlord/landlord.css'

/** 임대인 웹 공통 틀: 위에 로고, 아래에 방침·문의하기 링크. 창 제목에는 링크 값을 넣지 않는다(NFR-10) */
export default function LandlordLayout() {
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const showToast = useUiStore((state) => state.showToast)
  useEffect(() => {
    document.title = '방증 · 입주 기록 확인'
  }, [])

  return (
    <div className="bj-page bj-page-sub">
      <div className="bj-webhead">
        <div className="bj-logo">
          <span className="bj-logo-mark">
            <Icon name="shield" />
          </span>
          방증
        </div>
        <Chip>집주인용</Chip>
      </div>
      <main className="bj-view" id="main">
        <Outlet />
        <div className="bj-webfoot">
          <button type="button" onClick={() => setPrivacyOpen(true)}>
            개인정보 처리방침
          </button>
          <button type="button" onClick={() => showToast(inquiryMessage())}>
            문의하기
          </button>
        </div>
      </main>
      {privacyOpen ? <PrivacySheet onClose={() => setPrivacyOpen(false)} /> : null}
    </div>
  )
}
