import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { AppBar, Button, Icon, Loading, Note, PhotoImage, Sheet } from '@/components/common'
import { failureMessage } from '@/features/capture/messages'
import { lastAdditionDay, spacesToReupload } from '@/features/capture/confirmFailure'
import { formatMonthDay } from '@/features/capture/format'
import {
  canConfirm,
  countedPhotos,
  defectCount,
  isFilled,
  missingRequired,
  requiredFilledCount,
  skippedOptionalSpaces,
  spaceOf,
  totalPhotoCount,
} from '@/features/capture/selectors'
import { flawPhotos } from '@/lib/defects'
import { ALL_SPACES, REQUIRED_SPACES, SPACE_INFO, defectLabelText, type SpaceCode } from '@/features/capture/spaces'
import { useConfirmRecord, useFinalCheck } from '@/hooks/tenant/useTenantApi'
import { toApiFailure } from '@/services/api/errors'
import { useDraftStore } from '@/store/draftStore'
import DraftGate from './DraftGate'
import { photoSrc } from './parts'
import './capture.css'

/** T-08 최종 확인: 채운 곳과 빠진 곳을 훑어보고 확정 */
export default function ReviewPage() {
  return (
    <DraftGate>
      <ReviewBody />
    </DraftGate>
  )
}

function ReviewBody() {
  const navigate = useNavigate()
  const recordId = useDraftStore((state) => state.recordId)
  const spaces = useDraftStore((state) => state.spaces)
  const skippedChecked = useDraftStore((state) => state.skippedChecked)
  const confirmation = useDraftStore((state) => state.confirmation)
  const finalCheck = useFinalCheck(recordId)
  const confirm = useConfirmRecord(recordId)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [reupload, setReupload] = useState<SpaceCode[]>([])
  const [message, setMessage] = useState<string | null>(null)

  if (!recordId) return <Navigate to="/record" replace />
  if (confirmation) return <Navigate to="/record/sealed" replace />

  const missing = missingRequired(spaces)
  const skipped = skippedOptionalSpaces(spaces)
  const filledSpaces = ALL_SPACES.filter((code) => isFilled(spaceOf(spaces, code)))
  const ready = canConfirm(spaces, skippedChecked)
  const deadline = finalCheck.data?.additionDeadline
  const additionAvailable = finalCheck.data?.additionAvailableAfterConfirm ?? true

  const doConfirm = async () => {
    setSheetOpen(false)
    setMessage(null)
    setReupload([])
    try {
      await confirm.mutateAsync()
      navigate('/record/sealed', { replace: true })
    } catch (cause) {
      const failure = toApiFailure(cause)
      const again = spacesToReupload(failure)
      if (again.length > 0) {
        setReupload(again)
        setMessage('다시 올릴 공간이 있어요. 눌러서 바로 다시 찍을 수 있어요')
      } else {
        setMessage(failureMessage(failure))
      }
    }
  }

  return (
    <main className="bj-page bj-page-sub">
      <AppBar title="최종확인" onBack={() => navigate('/record')} />
      <div className="bj-view bj-pad">
        <h2 className="bj-h2 bj-mt8">
          확정하기 전에
          <br />
          한 번만 훑어보세요
        </h2>
        <div className="tc-stats bj-mt16">
          <div className="tc-stat"><b>{requiredFilledCount(spaces)}/{REQUIRED_SPACES.length}</b><span>필수 공간</span></div>
          <div className="tc-stat"><b>{totalPhotoCount(spaces)}</b><span>사진</span></div>
          <div className="tc-stat"><b>{defectCount(spaces)}</b><span>흠</span></div>
        </div>

        {missing.length > 0 ? (
          <div className="bj-mt12">
            <Note tone="warn" icon="alert" live>
              {missing.map((code) => SPACE_INFO[code].short).join(', ')}이(가) 비어 있어요. 눌러서 바로 찍을 수 있어요
            </Note>
          </div>
        ) : null}
        {reupload.length > 0 || message ? (
          <div className="bj-mt12">
            <Note tone="danger" icon="alert" live>{message}</Note>
            {reupload.length > 0 ? (
              <div className="bj-row bj-mt8" style={{ flexWrap: 'wrap' }}>
                {reupload.map((code) => (
                  <Button key={code} small variant="secondary" icon="camera" onClick={() => navigate(`/record/shoot/${code}`)}>
                    {SPACE_INFO[code].short} 다시 찍기
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <h3 className="tc-label bj-mt20">채운 곳</h3>
        <ul className="bj-lines bj-mt8">
          {filledSpaces.map((code) => {
            const space = spaceOf(spaces, code)
            const photos = countedPhotos(space)
            const labels = flawPhotos({ status: space.status, photos }).map((p) => defectLabelText(p.label) ?? '흠 사진')
            return (
              <li key={code} className="bj-line">
                <span className="bj-thumb">
                  {space.status === 'NOT_APPLICABLE' ? <Icon name="x" /> : <PhotoImage src={photoSrc(photos[0])} alt="" />}
                </span>
                <div>
                  <b>{SPACE_INFO[code].name}</b>
                  <div className="bj-line-sm">
                    {space.status === 'NOT_APPLICABLE'
                      ? `${code === 'KITCHEN' ? '주방 없음' : '해당 없음'} · 사진 없이 채움`
                      : `사진 ${photos.length}장 · ${labels.length ? labels.join(', ') : '흠 없음'}`}
                  </div>
                </div>
                <button type="button" className="bj-iconbtn" aria-label={`${SPACE_INFO[code].name} 고치기`} onClick={() => navigate(`/record/shoot/${code}`)}>
                  <Icon name="right" />
                </button>
              </li>
            )
          })}
          {missing.map((code) => (
            <li key={code} className="bj-line">
              <span className="bj-thumb"><Icon name="camera" /></span>
              <div>
                <b>{SPACE_INFO[code].name}</b>
                <div className="bj-line-sm" style={{ color: 'var(--danger)' }}>비어 있어요</div>
              </div>
              <Button small variant="secondary" onClick={() => navigate(`/record/shoot/${code}`)}>찍기</Button>
            </li>
          ))}
        </ul>

        {skipped.length > 0 ? (
          <>
            <h3 className="tc-label bj-mt20">찍지 않은 선택 공간</h3>
            <ul className="bj-lines bj-mt8">
              {skipped.map((code) => (
                <li key={code} className="bj-line">
                  <span className="bj-thumb"><Icon name="x" /></span>
                  <div><b>{SPACE_INFO[code].name}</b><div className="bj-line-sm">찍지 않음</div></div>
                  <span />
                </li>
              ))}
            </ul>
            <button
              type="button"
              role="checkbox"
              aria-checked={skippedChecked}
              className="tc-checkrow bj-mt8"
              onClick={() => useDraftStore.getState().setSkippedChecked(!skippedChecked)}
            >
              <span className="tc-box" aria-hidden="true">{skippedChecked ? <Icon name="check" /> : null}</span>
              <span>찍지 않은 곳을 확인했어요. 이 곳들은 기록에 남지 않아요</span>
            </button>
          </>
        ) : null}

        <div className="tc-deadline bj-mt12">
          <span className="bj-small" style={{ color: 'inherit' }}>확정 뒤 새 사진 덧붙이기</span>
          <b>
            {finalCheck.isPending
              ? '확인 중'
              : !additionAvailable
                ? '기간이 없어요'
                : deadline
                  ? `${formatMonthDay(lastAdditionDay(deadline))}까지`
                  : '확인하지 못했어요'}
          </b>
        </div>
        {!additionAvailable ? (
          <div className="bj-mt8"><Note tone="warn" icon="info">입주 7일이 지나서 확정한 뒤에는 덧붙이는 기간이 없어요</Note></div>
        ) : null}
        <div style={{ height: 16 }} />
      </div>
      <div className="bj-dock">
        <p className="bj-dock-hint" style={{ color: 'var(--ink)', fontWeight: 600 }}>확정 뒤에는 고칠 수 없어요</p>
        <div className="bj-dock-btns">
          <Button variant="seal" icon="lock" disabled={!ready} loading={confirm.isPending} onClick={() => setSheetOpen(true)}>
            입주 기록 확정
          </Button>
          {!ready && missing.length === 0 ? (
            <p className="bj-tiny tc-center">
              {skipped.length > 0 && !skippedChecked ? '찍지 않은 곳을 확인해 주세요' : '아직 올라가지 않은 사진이 있어요. 진행판에서 확인해 주세요'}
            </p>
          ) : null}
        </div>
      </div>
      {sheetOpen ? (
        <Sheet title="입주 기록을 확정할까요?" onClose={() => setSheetOpen(false)}>
          <p className="bj-body">
            확정하면 사진과 입주일을 고칠 수 없어요.
            {additionAvailable && deadline ? ` ${formatMonthDay(lastAdditionDay(deadline))}까지는 새 사진을 ` : ' 새 사진은 '}
            <b>덧붙이기</b>만 할 수 있어요.
          </p>
          <div className="tc-stack bj-mt24">
            <Button variant="seal" icon="lock" onClick={() => void doConfirm()}>확정하기</Button>
            <Button variant="ghost" onClick={() => setSheetOpen(false)}>돌아가기</Button>
          </div>
        </Sheet>
      ) : null}
      {confirm.isPending ? <Loading cover text="확정하는 중이에요" /> : null}
    </main>
  )
}
