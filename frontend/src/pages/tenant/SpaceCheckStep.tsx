import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { AppBar, Button, Icon, Note, PhotoImage, TextArea } from '@/components/common'
import { countedPhotos, spaceOf } from '@/features/capture/selectors'
import { SPACE_INFO, LOOK_ITEMS, type SpaceCode } from '@/features/capture/spaces'
import { failureMessage } from '@/features/capture/messages'
import { discardPhoto, editDetail, flushDetails } from '@/hooks/tenant/usePhotoUpload'
import { useSetSpaceStatus } from '@/hooks/tenant/useTenantApi'
import { toApiFailure } from '@/services/api/errors'
import { useDraftStore } from '@/store/draftStore'
import { UploadBadge, photoSrc } from './parts'
import './capture.css'

/** T-06 흠 있나요? 한 번 고르기. 흠 없음이면 마치고, 흠 있음이면 가까이 찍으러 간다 */
export default function SpaceCheckStep({ code }: { code: SpaceCode }) {
  const navigate = useNavigate()
  const info = SPACE_INFO[code]
  const recordId = useDraftStore((state) => state.recordId)
  const space = useDraftStore((state) => spaceOf(state.spaces, code))
  const setStatus = useSetSpaceStatus(recordId)
  const wide = countedPhotos(space).find((p) => p.shotType === 'WIDE')
  const [pick, setPick] = useState<'NO_DEFECT' | 'DEFECT' | null>(
    space.status === 'NO_DEFECT' || space.status === 'DEFECT' ? space.status : null,
  )
  const [memo, setMemo] = useState(wide?.text ?? '')
  const [lookOpen, setLookOpen] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const looks = LOOK_ITEMS.filter((item) => item.spaces.includes(code))

  if (!wide) {
    // 전체 사진이 없으면 이 단계가 의미 없으니 카메라로 돌려보낸다
    return <Navigate to={`/record/shoot/${code}`} replace />
  }

  const retake = async () => {
    setSaving(true)
    try {
      await discardPhoto(wide)
      navigate(`/record/shoot/${code}`, { replace: true })
    } catch (cause) {
      setMessage(failureMessage(toApiFailure(cause)))
    } finally {
      setSaving(false)
    }
  }

  const next = async () => {
    if (!pick) return
    setMessage(null)
    setSaving(true)
    try {
      await setStatus.mutateAsync({ code, status: pick })
      if (pick === 'DEFECT') {
        navigate(`/record/shoot/${code}?kind=close`)
        return
      }
      editDetail(wide.photoNo, { text: memo.trim() })
      await flushDetails(code)
      navigate('/record')
    } catch (cause) {
      setMessage(failureMessage(toApiFailure(cause)))
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="bj-page">
      <AppBar title={info.short} onBack={() => navigate(`/record/shoot/${code}`)} />
      <div className="bj-view bj-pad">
        <div className="bj-photo tc-photobox">
          <PhotoImage src={photoSrc(wide)} alt={`${info.short} 전체 사진`} />
          <span className="bj-photo-badge">전체</span>
        </div>
        <div className="bj-row bj-mt8" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="tc-retake" onClick={() => void retake()} disabled={saving}>
            <Icon name="refresh" />
            다시 찍기
          </button>
          <UploadBadge photo={wide} />
        </div>

        <h2 className="bj-h2 bj-mt16">이 공간에 흠이 있나요?</h2>
        <p className="bj-small bj-mt4">{info.parts}을 둘러보고 골라 주세요.</p>
        {looks.length > 0 ? (
          <div className="tc-lookbox">
            <button type="button" aria-expanded={lookOpen} onClick={() => setLookOpen((open) => !open)}>
              <Icon name="info" />
              <b>이 공간에서 먼저 볼 곳 {looks.length}가지</b>
              <span aria-hidden="true">{lookOpen ? '▴' : '▾'}</span>
            </button>
            {lookOpen ? (
              <div className="tc-lookbody">
                {looks.map((item) => (
                  <div key={item.title}><b>{item.title}</b><span>{item.hint}</span></div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="tc-choice" role="radiogroup" aria-label="흠이 있는지 고르기">
          <button type="button" role="radio" aria-checked={pick === 'NO_DEFECT'} className="tc-opt" onClick={() => setPick('NO_DEFECT')}>
            <span className="tc-opt-ic"><Icon name="check" /></span>
            <span><b>흠 없음</b><span className="tc-opt-sub">전체 사진 한 장으로 마쳐요</span></span>
            <span className="tc-radio" aria-hidden="true" />
          </button>
          <button type="button" role="radio" aria-checked={pick === 'DEFECT'} className="tc-opt" onClick={() => setPick('DEFECT')}>
            <span className="tc-opt-ic"><Icon name="flaw" /></span>
            <span><b>흠 있음</b><span className="tc-opt-sub">흠을 가까이 한 장 더 찍어요</span></span>
            <span className="tc-radio" aria-hidden="true" />
          </button>
        </div>

        {pick === 'NO_DEFECT' ? (
          <div className="bj-mt20">
            <TextArea label="짧은 메모" hint="선택" value={memo} onChange={setMemo} maxLength={100} placeholder="예: 도어락 새것으로 교체됨" />
          </div>
        ) : null}
        {message ? <div className="bj-mt12"><Note tone="danger" icon="alert" live>{message}</Note></div> : null}
        <div style={{ height: 16 }} />
      </div>
      <div className="bj-dock">
        <div className="bj-dock-btns">
          {pick === 'DEFECT' ? (
            <Button icon="camera" loading={saving} onClick={() => void next()}>가까이 찍기</Button>
          ) : (
            <Button disabled={!pick} loading={saving} onClick={() => void next()}>{info.short} 마치기</Button>
          )}
        </div>
      </div>
    </main>
  )
}
