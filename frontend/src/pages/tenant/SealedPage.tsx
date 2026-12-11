import { Navigate, useNavigate } from 'react-router'
import { Button, Chip, Icon } from '@/components/common'
import { lastAdditionDay } from '@/features/capture/confirmFailure'
import { formatMonthDay, formatMonthDayTime } from '@/features/capture/format'
import { defectCount, totalPhotoCount } from '@/features/capture/selectors'
import { useDraftStore } from '@/store/draftStore'
import { useFinalCheck } from '@/hooks/tenant/useTenantApi'
import './capture.css'

/** T-09 입주 기록 확정: 확정되면 잠기고 덧붙이기만 가능 */
export default function SealedPage() {
  const navigate = useNavigate()
  const recordId = useDraftStore((state) => state.recordId)
  const confirmation = useDraftStore((state) => state.confirmation)
  const spaces = useDraftStore((state) => state.spaces)
  const finalCheck = useFinalCheck(recordId)

  if (!recordId || !confirmation) return <Navigate to="/record" replace />

  const deadline = finalCheck.data?.additionDeadline
  const additionAvailable = finalCheck.data?.additionAvailableAfterConfirm ?? true
  const photos = totalPhotoCount(spaces) || confirmation.lockedPhotoCount

  return (
    <main className="bj-page">
      <div className="bj-view">
        <div className="bj-sealhead">
          <div className="bj-sealicon"><Icon name="lock" /></div>
          <h1 className="bj-h2">입주 기록을 잠갔어요</h1>
          <p className="bj-small bj-mt4">{formatMonthDayTime(confirmation.confirmedAt)} 확정 · 방증 시각 기준</p>
          {additionAvailable && deadline ? (
            <div className="bj-note bj-mt12" style={{ justifyContent: 'center', background: 'var(--add-soft)' }}>
              <Icon name="plus" />
              <b>{formatMonthDay(lastAdditionDay(deadline))}까지 사진을 덧붙일 수 있어요</b>
            </div>
          ) : null}
          <div className="bj-row bj-mt12" style={{ justifyContent: 'center', gap: 6 }}>
            <Chip icon="camera">사진 {photos}장</Chip>
            <Chip icon="flaw">흠 {defectCount(spaces)}건</Chip>
          </div>
        </div>
        <div className="bj-pad bj-mt16">
          <ul className="bj-lines bj-lines-flat">
            <li className="bj-line">
              <span className="bj-thumb" style={{ color: 'var(--primary)' }}><Icon name="lock" /></span>
              <div><b>사진과 입주일은 이제 고칠 수 없어요</b><div className="bj-line-sm">내 계정에 잠긴 채로 보관돼요</div></div>
              <span />
            </li>
            <li className="bj-line">
              <span className="bj-thumb" style={{ color: 'var(--primary)' }}><Icon name="plus" /></span>
              <div><b>덧붙이기만 가능</b><div className="bj-line-sm">살아 보니 보이는 흠은 따로 붙여요</div></div>
              <span />
            </li>
            <li className="bj-line">
              <span className="bj-thumb" style={{ color: 'var(--primary)' }}><Icon name="share" /></span>
              <div><b>다음 할 일: 집주인에게 알리기</b><div className="bj-line-sm">링크를 열면 열람한 기록이 남아요</div></div>
              <span />
            </li>
          </ul>
          <div style={{ height: 16 }} />
        </div>
      </div>
      <div className="bj-dock">
        <div className="bj-dock-btns">
          <Button icon="share" onClick={() => navigate('/share')}>집주인에게 알리기</Button>
          <Button variant="ghost" onClick={() => navigate('/status')}>나중에 보내기</Button>
        </div>
      </div>
    </main>
  )
}
