import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Dialog, Icon, Note, PrivacySheet, Sheet, Switch } from '@/components/common'
import type { IconName } from '@/components/common/Icon'
import TenantScreen from '@/layouts/TenantScreen'
import { toApiFailure } from '@/services/api/errors'
import { syncAlertsAfterDateChange, useAlertSetting, useChangeMoveOutDate, useCurrentRecord, useToggleAlert } from '@/hooks/useTenantLate'
import { failureText } from '@/lib/errorText'
import { formatDateValue } from '@/lib/dates'
import { inquiryMessage } from '@/lib/inquiry'
import { useAuthStore, useUiStore } from '@/store'

interface RowProps {
  icon: IconName
  title: string
  sub?: string
  action?: string
  onClick?: () => void
}

function Row({ icon, title, sub, action, onClick }: RowProps) {
  const body = (
    <>
      <span className="bj-setrow-ic" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <span>
        <b>{title}</b>
        {sub ? <span className="bj-setrow-sub">{sub}</span> : null}
      </span>
    </>
  )
  // 누를 수 없는 줄(고칠 수 없는 입주 정보)에는 화살표를 두지 않아 눌릴 것처럼 보이지 않게 한다
  if (!onClick) {
    return (
      <li>
        <div className="bj-setrow">{body}</div>
      </li>
    )
  }
  return (
    <li>
      <button type="button" className="bj-setrow" onClick={onClick}>
        {body}
        {action ? <span className="bj-setrow-act">{action}</span> : <Icon name="right" />}
      </button>
    </li>
  )
}

type Open = null | 'date' | 'privacy' | 'logout' | 'withdraw'

/** T-14 내 정보·설정 */
export default function SettingsPage() {
  const navigate = useNavigate()
  const clearAuth = useAuthStore((state) => state.clearAuth)
  const showToast = useUiStore((state) => state.showToast)
  const { record } = useCurrentRecord()
  const alert = useAlertSetting()
  const toggle = useToggleAlert(record?.additionOpen ? record.additionDeadline : undefined)
  const changeDate = useChangeMoveOutDate(record?.recordId)
  const [open, setOpen] = useState<Open>(null)
  const [date, setDate] = useState('')
  const [dateError, setDateError] = useState<string | null>(null)
  const [understood, setUnderstood] = useState(false)

  const close = () => {
    setOpen(null)
    setDateError(null)
    setUnderstood(false)
  }

  const saveDate = () => {
    if (!date) {
      setDateError('날짜를 골라 주세요')
      return
    }
    if (record && date <= record.moveInDate.slice(0, 10)) {
      setDateError('퇴거 예정일은 입주일보다 뒤여야 해요')
      return
    }
    changeDate.mutate(date, {
      onSuccess: (result) => {
        void syncAlertsAfterDateChange(result.moveOutAlertDates, record?.additionOpen ? record.additionDeadline : undefined)
        close()
        showToast('퇴거 예정일을 바꿨어요')
      },
      onError: (error) => setDateError(failureText(toApiFailure(error))),
    })
  }

  const onToggle = (next: boolean) => {
    toggle.mutate(next, {
      onSuccess: (result) => {
        if (next && !result.granted) showToast('휴대폰 설정에서 알림을 허락해 주세요')
      },
    })
  }

  const logout = () => {
    clearAuth()
    close()
    navigate('/welcome', { replace: true })
  }

  return (
    <TenantScreen tabs sub>
      <div className="bj-head">
        <h1 className="bj-eyebrow">내 정보</h1>
        <div className="bj-locked bj-mt8">
          <span className="bj-locked-ic" aria-hidden="true">
            <Icon name="msg" />
          </span>
          <div>
            <b className="bj-h3">카카오 계정으로 로그인됨</b>
            <div className="bj-tiny">이름·전화번호는 받지 않았어요</div>
          </div>
        </div>
      </div>
      <div className="bj-pad bj-mt12">
        <h2 className="bj-small bj-mt8" style={{ fontWeight: 700 }}>내 집</h2>
        <ul className="bj-setlist bj-mt8">
          <Row icon="home" title="입주한 집" sub={record ? `${record.address} ${record.addressDetail}` : '불러오는 중'} />
          <Row icon="cal" title="입주일" sub={record ? `${formatDateValue(record.moveInDate)} · 고칠 수 없음` : '불러오는 중'} />
          <Row
            icon="cal"
            title="퇴거 예정일"
            sub={record?.moveOutDate ? formatDateValue(record.moveOutDate) : '정하지 않았어요'}
            action="바꾸기"
            onClick={() => {
              setDate(record?.moveOutDate?.slice(0, 10) ?? '')
              setOpen('date')
            }}
          />
          <Row icon="refresh" title="퇴거 기록 시작하기" sub="퇴거 날 같은 자리에서 다시 찍어요" onClick={() => navigate('/moveout')} />
        </ul>

        <h2 className="bj-small bj-mt16" style={{ fontWeight: 700 }}>알림</h2>
        <ul className="bj-setlist bj-mt8">
          <li>
            <div className="bj-setrow">
              <span className="bj-setrow-ic" aria-hidden="true">
                <Icon name="bell" />
              </span>
              <span>
                <b>퇴거 알림</b>
                <span className="bj-setrow-sub">
                  {alert.data?.available === false ? '휴대폰 앱에서만 켤 수 있어요' : '한 달 전 · 2주 전 · 당일 · 덧붙이기 마지막 날'}
                </span>
              </span>
              <Switch
                label="퇴거 알림"
                checked={alert.data?.enabled ?? false}
                disabled={!alert.data?.available || toggle.isPending}
                onChange={onToggle}
              />
            </div>
          </li>
        </ul>

        <h2 className="bj-small bj-mt16" style={{ fontWeight: 700 }}>도움</h2>
        <ul className="bj-setlist bj-mt8">
          <Row icon="lock" title="개인정보 처리방침" onClick={() => setOpen('privacy')} />
          <Row icon="msg" title="문의하기" sub="링크·기록에 문제가 있을 때" onClick={() => showToast(inquiryMessage())} />
          <Row icon="left" title="로그아웃" onClick={() => setOpen('logout')} />
        </ul>
        <div className="bj-pad bj-mt8">
          <Button variant="ghost" onClick={() => setOpen('withdraw')}>
            탈퇴하고 기록 지우기
          </Button>
        </div>
        <div style={{ height: 16 }} />
      </div>

      {open === 'date' ? (
        <Sheet title="퇴거 예정일 바꾸기" onClose={close}>
          <div className="bj-pad">
            <label className="bj-label" htmlFor="moveout-date">
              퇴거 예정일
            </label>
            <input id="moveout-date" className="bj-input bj-date-input" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            <p className="bj-tiny bj-mt8">바꾸면 퇴거 알림 날짜도 새로 맞춰져요</p>
            {dateError ? (
              <div className="bj-mt12">
                <Note tone="danger" icon="alert" live>
                  {dateError}
                </Note>
              </div>
            ) : null}
            <div className="bj-dialog-actions">
              <Button loading={changeDate.isPending} onClick={saveDate}>
                저장하기
              </Button>
            </div>
          </div>
        </Sheet>
      ) : null}
      {open === 'privacy' ? <PrivacySheet onClose={close} /> : null}
      {open === 'logout' ? (
        <Dialog
          title="로그아웃할까요?"
          onClose={close}
          actions={
            <>
              <Button onClick={logout}>로그아웃</Button>
              <Button variant="ghost" onClick={close}>
                취소
              </Button>
            </>
          }
        >
          기록은 지워지지 않아요. 다시 카카오로 로그인하면 볼 수 있어요.
        </Dialog>
      ) : null}
      {open === 'withdraw' ? (
        <Dialog
          title="탈퇴하고 기록을 지울까요?"
          onClose={close}
          actions={
            <>
              <Button
                variant="danger"
                disabled={!understood}
                onClick={() => {
                  close()
                  showToast('시험용이라 지우지 않았어요')
                }}
              >
                탈퇴하기
              </Button>
              <Button variant="ghost" onClick={close}>
                돌아가기
              </Button>
            </>
          }
        >
          입주 기록과 사진이 모두 지워지고 되살릴 수 없어요. 집주인에게 보낸 링크도 더 이상 열리지 않아요.
          <button type="button" role="checkbox" aria-checked={understood} className="bj-link-btn bj-mt12" onClick={() => setUnderstood(!understood)}>
            {understood ? '☑' : '☐'} 되살릴 수 없다는 것을 알아요
          </button>
        </Dialog>
      ) : null}
    </TenantScreen>
  )
}
