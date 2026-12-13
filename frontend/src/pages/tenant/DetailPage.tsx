import { useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { AppBar, Button, Icon, Note, PhotoImage, TextArea } from '@/components/common'
import { countedPhotos, spaceOf } from '@/features/capture/selectors'
import { DEFECT_LABELS, SPACE_INFO, isSpaceCode, type DefectLabel, type SpaceCode } from '@/features/capture/spaces'
import { failureMessage } from '@/features/capture/messages'
import { editDetail, flushDetails } from '@/hooks/tenant/usePhotoUpload'
import { toApiFailure } from '@/services/api/errors'
import { PHOTO_LIMITS } from '@/features/photo'
import { useDraftStore } from '@/store/draftStore'
import DraftGate from './DraftGate'
import { UploadBadge, photoSrc } from './parts'
import './capture.css'

const kindText = (shot: 'WIDE' | 'CLOSE') => (shot === 'WIDE' ? '전체' : '가까이')

/** T-07 상세 기록: 사진마다 흠 이름표 1개(선택)와 100자 글 */
export default function DetailPage() {
  const params = useParams()
  const code = params.space
  const recordId = useDraftStore((state) => state.recordId)
  if (!isSpaceCode(code) || !recordId) return <Navigate to="/record" replace />
  return (
    <DraftGate>
      <DetailBody code={code} />
    </DraftGate>
  )
}

function DetailBody({ code }: { code: SpaceCode }) {
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const info = SPACE_INFO[code]
  const space = useDraftStore((state) => spaceOf(state.spaces, code))
  const photos = countedPhotos(space)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  if (photos.length === 0) return <Navigate to={`/record/shoot/${code}`} replace />

  const wanted = search.get('photo')
  const current =
    photos.find((p) => p.photoNo === wanted) ?? [...photos].reverse().find((p) => p.shotType === 'CLOSE') ?? photos[0]!
  const full = photos.length >= PHOTO_LIMITS.perSpace
  const showWarn = current.label === 'SMELL' || current.label === 'NOT_WORKING'

  const toggleLabel = (label: DefectLabel) =>
    editDetail(current.photoNo, { label: current.label === label ? null : label })

  const finish = async () => {
    setSaving(true)
    setMessage(null)
    try {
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
      <AppBar title={`${info.short} · 흠 기록`} onBack={() => navigate(`/record/shoot/${code}?kind=close`)} />
      <div className="bj-view bj-pad">
        <div className="bj-photo tc-photobox">
          <PhotoImage src={photoSrc(current)} alt={`${info.short} ${kindText(current.shotType)} 사진`} />
          <span className="bj-photo-badge">{kindText(current.shotType)}</span>
        </div>
        <div className="bj-mt8"><UploadBadge photo={current} /></div>

        <div className="bj-mt20">
          <TextArea
            label="어떤 흠인지 짧게"
            hint="선택 · 건너뛰어도 돼요"
            value={current.text ?? ''}
            onChange={(text) => editDetail(current.photoNo, { text })}
            maxLength={100}
            placeholder="예: 거실 바닥 가운데 찍힘"
          />
        </div>

        {current.shotType === 'CLOSE' ? (
          <div className="bj-field bj-mt12">
            <span className="bj-field-label" id="label-title">흠 이름표<em>하나만 눌러도 돼요</em></span>
            <div className="bj-tags" role="group" aria-labelledby="label-title">
              {DEFECT_LABELS.map((item) => (
                <button key={item.value} type="button" className="bj-tag" aria-pressed={current.label === item.value} onClick={() => toggleLabel(item.value)}>
                  {current.label === item.value ? <Icon name="check" /> : null}
                  {item.text}
                </button>
              ))}
            </div>
            {showWarn ? <p className="bj-tiny bj-mt4">사진만으로는 알기 어려워요. 위에 한 줄 적어 두면 좋아요</p> : null}
          </div>
        ) : null}

        <div className="bj-field bj-mt20">
          <span className="bj-field-label">이 공간 사진<em>{photos.length}/{PHOTO_LIMITS.perSpace}</em></span>
          <div className="tc-strip">
            {photos.map((photo) => (
              <button
                key={photo.photoNo}
                type="button"
                className="tc-strip-item"
                aria-current={photo.photoNo === current.photoNo}
                aria-label={`${kindText(photo.shotType)} 사진 보기`}
                onClick={() => {
                  const nextSearch = new URLSearchParams(search)
                  nextSearch.set('photo', photo.photoNo)
                  setSearch(nextSearch, { replace: true })
                }}
              >
                <PhotoImage src={photoSrc(photo)} alt="" />
                <span className="tc-strip-k">{kindText(photo.shotType)}</span>
              </button>
            ))}
            {full ? null : (
              <button type="button" className="tc-strip-item tc-strip-add" aria-label="가까이 한 장 더" onClick={() => navigate(`/record/shoot/${code}?kind=close`)}>
                <Icon name="plus" />
              </button>
            )}
          </div>
        </div>
        {message ? <div className="bj-mt12"><Note tone="danger" icon="alert" live>{message}</Note></div> : null}
        <div style={{ height: 16 }} />
      </div>
      <div className="bj-dock">
        <div className="bj-dock-btns" style={{ gridTemplateColumns: '1fr 1.4fr' }}>
          <Button variant="line" disabled={full} onClick={() => navigate(`/record/shoot/${code}?kind=close`)}>한 장 더</Button>
          <Button loading={saving} onClick={() => void finish()}>{info.short} 마치기</Button>
        </div>
      </div>
    </main>
  )
}

