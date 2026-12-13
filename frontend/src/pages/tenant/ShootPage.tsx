import { useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon, PhotoImage } from '@/components/common'
import { PHOTO_LIMITS } from '@/features/photo'
import { useCameraShooter } from '@/features/capture/useCameraShooter'
import { countedPhotos, spaceOf } from '@/features/capture/selectors'
import { SPACE_INFO, isSpaceCode, type SpaceCode } from '@/features/capture/spaces'
import { failureMessage } from '@/features/capture/messages'
import { addCapturedPhoto } from '@/hooks/tenant/usePhotoUpload'
import { useSetSpaceStatus } from '@/hooks/tenant/useTenantApi'
import { toApiFailure } from '@/services/api/errors'
import { useUiStore } from '@/store'
import { useDraftStore } from '@/store/draftStore'
import CameraFinder from './CameraFinder'
import DraftGate from './DraftGate'
import { LookSheet, UploadBadge, photoSrc } from './parts'
import SpaceCheckStep from './SpaceCheckStep'
import './capture.css'

/** T-05 공간 촬영 + T-06 흠 있나요(같은 주소, step=check). 사진첩 선택 없이 앱 카메라로만 찍는다 */
export default function ShootPage() {
  const params = useParams()
  const [search] = useSearchParams()
  const code = params.space
  const recordId = useDraftStore((state) => state.recordId)
  if (!isSpaceCode(code)) return <Navigate to="/record" replace />
  if (!recordId) return <Navigate to="/record" replace />
  return (
    <DraftGate>
      {search.get('step') === 'check' ? <SpaceCheckStep code={code} /> : <CameraStep code={code} />}
    </DraftGate>
  )
}

function CameraStep({ code }: { code: SpaceCode }) {
  const navigate = useNavigate()
  const [search, setSearch] = useSearchParams()
  const info = SPACE_INFO[code]
  const recordId = useDraftStore((state) => state.recordId)
  const space = useDraftStore((state) => spaceOf(state.spaces, code))
  const setStatus = useSetSpaceStatus(recordId)
  const shooter = useCameraShooter()
  const { session, ready, busy } = shooter
  const [lookOpen, setLookOpen] = useState(false)
  const kind = search.get('kind') === 'close' ? 'CLOSE' : 'WIDE'

  const photos = countedPhotos(space)
  const count = photos.length
  const hasWide = photos.some((p) => p.shotType === 'WIDE')
  const hasClose = photos.some((p) => p.shotType === 'CLOSE')
  const last = space.photos[space.photos.length - 1]
  const full = count >= PHOTO_LIMITS.perSpace
  const needClose = space.status === 'DEFECT' && !hasClose
  const canFinish = hasWide && !needClose

  const shoot = async () => {
    if (busy || full) return
    const processed = await shooter.shoot()
    if (processed) addCapturedPhoto(code, kind, processed)
  }

  const finish = () => {
    if (space.status === 'DEFECT') navigate(`/record/shoot/${code}/detail`)
    else navigate(`/record/shoot/${code}?step=check`)
  }

  const noKitchen = async () => {
    try {
      await setStatus.mutateAsync({ code, status: 'NOT_APPLICABLE' })
      useUiStore.getState().showToast('주방 없음으로 채웠어요')
      navigate('/record', { replace: true })
    } catch (cause) {
      useUiStore.getState().showToast(failureMessage(toApiFailure(cause)))
    }
  }

  const setKind = (next: 'WIDE' | 'CLOSE') => {
    const nextSearch = new URLSearchParams(search)
    if (next === 'CLOSE') nextSearch.set('kind', 'close')
    else nextSearch.delete('kind')
    setSearch(nextSearch, { replace: true })
  }

  return (
    <main className="tc-cam">
      <div className="tc-cam-top">
        <button type="button" className="bj-iconbtn" onClick={() => navigate('/record')} aria-label="닫기">
          <Icon name="x" />
        </button>
        <h1 className="tc-cam-title">{info.short} · {kind === 'WIDE' ? '전체' : '가까이'} 사진</h1>
        <span className="tc-cam-count" aria-label={`${count}장 찍음, 최대 ${PHOTO_LIMITS.perSpace}장`}>{count}/{PHOTO_LIMITS.perSpace}</span>
        <button type="button" className="bj-iconbtn" onClick={() => setLookOpen(true)} aria-label="먼저 볼 곳 안내">
          <Icon name="info" />
        </button>
      </div>

      <CameraFinder
        shooter={shooter}
        tip={needClose ? '흠이 화면 가운데 오게 가까이 한 장 찍어 주세요' : kind === 'WIDE' ? info.tip : '흠이 화면 가운데 오게 가까이'}
      />

      <div className="tc-camctl">
        {code === 'KITCHEN' && count === 0 ? (
          <button type="button" className="tc-nonechip" onClick={() => void noKitchen()} disabled={setStatus.isPending}>
            주방 없음
          </button>
        ) : null}
        <div className="tc-kinds" role="group" aria-label="사진 종류">
          <button type="button" aria-pressed={kind === 'WIDE'} onClick={() => setKind('WIDE')}>전체</button>
          <button type="button" aria-pressed={kind === 'CLOSE'} onClick={() => setKind('CLOSE')}>가까이</button>
        </div>
        <div className="tc-shutrow">
          <div>
            {last ? (
              <button type="button" className="tc-lastshot" onClick={() => navigate(`/record/shoot/${code}/detail?photo=${last.photoNo}`)} aria-label="방금 찍은 사진 보기">
                <PhotoImage src={photoSrc(last)} alt="" />
              </button>
            ) : null}
          </div>
          <button type="button" className="tc-shutter" onClick={() => void shoot()} disabled={busy || full || (session.needsPreview && !ready)} aria-label={full ? '5장을 모두 찍었어요' : '찍기'}>
            <span />
          </button>
          {canFinish ? (
            <button type="button" className="tc-camdone" onClick={finish}>완료</button>
          ) : <span />}
        </div>
        <div role="status" aria-live="polite" style={{ minHeight: 28 }}>
          {last ? <UploadBadge photo={last} /> : null}
        </div>
      </div>
      {lookOpen ? <LookSheet current={code} onClose={() => setLookOpen(false)} /> : null}
    </main>
  )
}
