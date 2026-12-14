import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { AppBar, Icon, Loading, Note, PhotoImage } from '@/components/common'
import PhotoSheet from '@/components/record/PhotoSheet'
import TenantScreen from '@/layouts/TenantScreen'
import { useCameraShooter } from '@/features/capture/useCameraShooter'
import { SPACE_INFO, isSpaceCode, type SpaceCode } from '@/features/capture/spaces'
import type { ProcessedPhoto } from '@/features/photo'
import { usePhaseShots, type PhaseShot } from '@/hooks/tenant/usePhaseShots'
import { useCurrentRecord, useOriginalUrl, useProgressBoard, useSetMoveOutSpaceStatus } from '@/hooks/useTenantLate'
import { formatDateTime } from '@/lib/dates'
import { kitchenAbsentAtMoveIn } from '@/lib/kitchen'
import { failureText } from '@/lib/errorText'
import { defectLabelName } from '@/lib/labels'
import { toApiFailure } from '@/services/api/errors'
import { useUiStore } from '@/store'
import type { RecordSchemas } from '@/types/api'
import CameraFinder from './CameraFinder'
import { UploadBadge } from './parts'
import './capture.css'

type Photo = RecordSchemas['TenantPhotoView']
type Shot = RecordSchemas['ShotType']

const kindText = (kind: Shot) => (kind === 'WIDE' ? '전체' : '가까이')

/** T-17 퇴거 촬영: 입주 때 사진을 먼저 보고, 같은 공간을 같은 자리에서 찍는다(흠이 있던 곳은 가까이도) */
export default function OutShootPage() {
  const { space } = useParams()
  const navigate = useNavigate()
  const { record, isPending } = useCurrentRecord()
  const board = useProgressBoard(record?.recordId, 'MOVE_OUT')

  if (!isSpaceCode(space)) return <Navigate to="/moveout" replace />
  if (isPending || (board.isPending && record)) return <Loading />
  if (!record || board.isError) {
    return (
      <TenantScreen>
        <AppBar title="퇴거 촬영" onBack={() => navigate('/moveout')} />
        <div className="bj-pad">
          <Note tone="danger" icon="alert" live>
            {board.isError ? failureText(toApiFailure(board.error)) : '입주 기록을 먼저 확정해 주세요'}
          </Note>
        </div>
      </TenantScreen>
    )
  }

  const moveIn = (record.spaces.find((item) => item.spaceCode === space)?.photos ?? []).filter((photo) => photo.phase === 'MOVE_IN')
  const existing: PhaseShot[] = (board.data?.spaces.find((item) => item.spaceCode === space)?.photos ?? [])
    .filter((photo) => photo.phase === 'MOVE_OUT' && photo.hashMatch === 'MATCH')
    .map((photo) => ({ photoNo: photo.photoNo, spaceCode: space, shotType: photo.shotType, state: 'uploaded', thumbUrl: photo.thumbnail.url }))
  const noKitchenAllowed = space === 'KITCHEN' && kitchenAbsentAtMoveIn(record)
  return <OutShootBody key={space} recordId={record.recordId} code={space} moveIn={moveIn} existing={existing} noKitchenAllowed={noKitchenAllowed} />
}

function MoveInSheet({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const original = useOriginalUrl(photo.photoNo)
  return (
    <PhotoSheet
      title={`입주 때 사진 · ${kindText(photo.shotType)}`}
      imageUrl={original.data?.url ?? photo.thumbnail.url}
      loading={original.isPending}
      failed={original.isError}
      labelName={photo.label ? defectLabelName(photo.label) : null}
      text={photo.text}
      savedAtText={formatDateTime(photo.receivedAt)}
      onClose={onClose}
    />
  )
}

function OutShootBody({ recordId, code, moveIn, existing, noKitchenAllowed }: { recordId: string; code: SpaceCode; moveIn: Photo[]; existing: PhaseShot[]; noKitchenAllowed: boolean }) {
  const navigate = useNavigate()
  const info = SPACE_INFO[code]
  const { shots, add, retry, remove, settled } = usePhaseShots({ recordId, phase: 'MOVE_OUT', initial: existing })
  const setStatus = useSetMoveOutSpaceStatus(recordId)
  const [big, setBig] = useState<Photo | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const wideIn = moveIn.find((photo) => photo.shotType === 'WIDE') ?? moveIn[0]
  const closeIn = moveIn.filter((photo) => photo.shotType === 'CLOSE')
  const needs: Shot[] = closeIn.length > 0 ? ['WIDE', 'CLOSE'] : ['WIDE']
  const counted = shots.filter((shot) => shot.state !== 'mismatch')
  const nextKind = needs.find((kind) => !counted.some((shot) => shot.shotType === kind))
  const complete = nextKind === undefined
  const last = shots[shots.length - 1]
  const inForKind = (kind: Shot) => moveIn.find((photo) => photo.shotType === kind) ?? wideIn

  const finish = async () => {
    setSaving(true)
    setError(null)
    try {
      await setStatus.mutateAsync({ code, status: counted.some((shot) => shot.shotType === 'CLOSE') ? 'DEFECT' : 'NO_DEFECT' })
      useUiStore.getState().showToast(`${info.short} 퇴거 사진을 남겼어요`)
      navigate('/moveout', { replace: true })
    } catch (cause) {
      setError(failureText(toApiFailure(cause)))
    } finally {
      setSaving(false)
    }
  }

  // 입주 때 "주방 없음"이었던 기록만: 입주 화면과 같은 문구·동작으로 퇴거 상태를 해당 없음으로 남긴다
  const noKitchen = async () => {
    setSaving(true)
    setError(null)
    try {
      await setStatus.mutateAsync({ code, status: 'NOT_APPLICABLE' })
      useUiStore.getState().showToast('주방 없음으로 채웠어요')
      navigate('/moveout', { replace: true })
    } catch (cause) {
      setError(failureText(toApiFailure(cause)))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <OutCamera
        title={`퇴거 · ${info.short} ${kindText(nextKind ?? needs[needs.length - 1]!)}`}
        count={counted.length}
        total={needs.length}
        kinds={needs}
        current={nextKind}
        tip={!wideIn ? '입주 때 사진이 없어요. 지금 모습을 찍어 두세요' : nextKind === 'CLOSE' ? '입주 때 흠 자리를 같은 거리에서' : '입주 사진과 같은 자리에서 맞춰 찍어요'}
        reference={nextKind ? inForKind(nextKind) : wideIn}
        last={last}
        done={complete && settled}
        saving={saving}
        error={error}
        onClose={() => navigate('/moveout', { replace: true })}
        onShot={(processed) => {
          if (!nextKind) return
          if (add(code, nextKind, processed) && nextKind === 'WIDE' && needs.length === 2) {
            useUiStore.getState().showToast('입주 때 흠 자리도 가까이 찍어요')
          }
        }}
        onShowReference={(photo) => setBig(photo)}
        onRetry={retry}
        onRetake={(photoNo) => void remove(photoNo)}
        onFinish={() => void finish()}
        onNoKitchen={noKitchenAllowed && counted.length === 0 ? () => void noKitchen() : undefined}
      />
      {big ? <MoveInSheet photo={big} onClose={() => setBig(null)} /> : null}
    </>
  )
}

interface OutCameraProps {
  title: string
  count: number
  total: number
  kinds: Shot[]
  current: Shot | undefined
  tip: string
  reference: Photo | undefined
  last: PhaseShot | undefined
  done: boolean
  saving: boolean
  error: string | null
  onClose: () => void
  onShot: (processed: ProcessedPhoto) => void
  onShowReference: (photo: Photo) => void
  onRetry: (photoNo: string) => void
  onRetake: (photoNo: string) => void
  onFinish: () => void
  /** 입주 때 주방 없음이었고 아직 한 장도 안 찍었을 때만 */
  onNoKitchen?: () => void
}

function OutCamera(props: OutCameraProps) {
  const shooter = useCameraShooter()
  const { busy, ready, session } = shooter
  const shoot = async () => {
    if (!props.current) return
    const processed = await shooter.shoot()
    if (processed) props.onShot(processed)
  }
  return (
    <main className="tc-cam">
      <div className="tc-cam-top">
        <button type="button" className="bj-iconbtn" onClick={props.onClose} aria-label="닫기">
          <Icon name="x" />
        </button>
        <h1 className="tc-cam-title">{props.title}</h1>
        <span className="tc-cam-count" aria-label={`${props.count}장 찍음, ${props.total}장 필요`}>{props.count}/{props.total}</span>
        <span style={{ width: 44 }} />
      </div>
      <CameraFinder shooter={shooter} tip={props.tip} />
      <div className="tc-camctl">
        {props.onNoKitchen ? (
          <button type="button" className="tc-nonechip" onClick={props.onNoKitchen} disabled={props.saving}>
            주방 없음
          </button>
        ) : null}
        <div className="tc-kinds-static" aria-label="찍을 사진 종류">
          {props.kinds.map((kind) => (
            <span key={kind} aria-current={kind === props.current ? 'step' : undefined}>{kindText(kind)}</span>
          ))}
        </div>
        <div className="tc-shutrow">
          <div>
            {props.reference ? (
              <button type="button" className="tc-lastshot" aria-label="입주 사진 크게 보기" onClick={() => props.onShowReference(props.reference!)}>
                <PhotoImage src={props.reference.thumbnail.url} alt="" />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className="tc-shutter"
            onClick={() => void shoot()}
            disabled={busy || !props.current || (session.needsPreview && !ready)}
            aria-label={props.current ? '찍기' : '필요한 사진을 모두 찍었어요'}
          >
            <span />
          </button>
          {props.done ? (
            <button type="button" className="tc-camdone" disabled={props.saving} onClick={props.onFinish}>완료</button>
          ) : <span />}
        </div>
        <div role="status" aria-live="polite" style={{ minHeight: 44 }} className="bj-row">
          {props.last ? <UploadBadge photo={{ upload: props.last.state }} onRetry={() => props.onRetry(props.last!.photoNo)} /> : null}
          {props.last ? (
            <button type="button" className="tc-nonechip" onClick={() => props.onRetake(props.last!.photoNo)}>지우고 다시 찍기</button>
          ) : null}
        </div>
        {props.error ? <p role="alert" style={{ color: '#fff', fontSize: 14 }}>{props.error}</p> : null}
      </div>
    </main>
  )
}
