import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { AppBar, Button, Dock, Icon, Loading, Note, PhotoImage, TextArea } from '@/components/common'
import TenantScreen from '@/layouts/TenantScreen'
import { lastAdditionDay } from '@/features/capture/confirmFailure'
import { useCameraShooter } from '@/features/capture/useCameraShooter'
import { ALL_SPACES, DEFECT_LABELS, SPACE_INFO, type DefectLabel, type SpaceCode } from '@/features/capture/spaces'
import { PHOTO_LIMITS, type ProcessedPhoto } from '@/features/photo'
import { usePhaseShots } from '@/hooks/tenant/usePhaseShots'
import { useCurrentRecord, useRegisterAddition } from '@/hooks/useTenantLate'
import { formatDay, moveInDayNumber } from '@/lib/dates'
import { failureText } from '@/lib/errorText'
import { toApiFailure } from '@/services/api/errors'
import { newIdempotencyKey } from '@/services/api/idempotency'
import { useUiStore } from '@/store'
import CameraFinder from './CameraFinder'
import { UploadBadge, photoSrc } from './parts'
import './capture.css'

/** 늦게 남긴 까닭 고르기(프로토타입 REASONS). 서버에는 글 한 줄(100자 이내)로 보낸다 */
const REASONS = ['살아 보니 알게 됨', '입주 날엔 못 봄']

const dayNow = (moveInDate: string) => moveInDayNumber(moveInDate, new Date().toISOString())

/** T-13 추가 기록: 입주 기록을 확정한 뒤 7일 안에 흠 사진을 따로 덧붙인다. 앱 카메라로만 찍는다 */
export default function AddPage() {
  const navigate = useNavigate()
  const { record, isPending } = useCurrentRecord()
  const [ended, setEnded] = useState(false)

  if (isPending) return <Loading />

  const back = () => navigate('/status')
  if (!record || !record.moveInConfirmedAt) {
    return (
      <TenantScreen>
        <AppBar title="추가 기록" onBack={back} />
        <div className="bj-pad">
          <Note tone="danger" icon="alert" live>입주 기록을 먼저 확정해 주세요</Note>
        </div>
      </TenantScreen>
    )
  }
  if (ended || !record.additionOpen) {
    return (
      <TenantScreen>
        <AppBar title="추가 기록" onBack={back} />
        <div className="bj-pad">
          <Note tone="warn" icon="alert" live>추가 기록 기간이 끝났어요</Note>
          <p className="bj-small bj-mt12">7일이 지나도 집주인에게 수리를 요청할 수 있어요.</p>
          <div className="bj-mt20"><Button variant="line" onClick={back}>돌아가기</Button></div>
        </div>
      </TenantScreen>
    )
  }
  return <AddForm record={record} onEnded={() => setEnded(true)} />
}

type OpenRecord = NonNullable<ReturnType<typeof useCurrentRecord>['record']>

function AddForm({ record, onEnded }: { record: OpenRecord; onEnded: () => void }) {
  const navigate = useNavigate()
  const register = useRegisterAddition(record.recordId)
  const { shots, add, retry, remove, settled } = usePhaseShots({ recordId: record.recordId, phase: 'ADDITION' })
  const [space, setSpace] = useState<SpaceCode | null>(null)
  const [label, setLabel] = useState<DefectLabel | null>(null)
  const [reason, setReason] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [shooting, setShooting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const keyRef = useRef<string | null>(null)

  const day = dayNow(record.moveInDate)
  const full = shots.length >= PHOTO_LIMITS.perSpace

  if (shooting && space) {
    return (
      <AddCamera
        code={space}
        count={shots.length}
        onClose={() => setShooting(false)}
        onShot={(processed) => {
          if (add(space, 'CLOSE', processed)) setShooting(false)
        }}
      />
    )
  }

  const save = () => {
    setError(null)
    keyRef.current = keyRef.current ?? newIdempotencyKey()
    const trimmed = text.trim()
    const body = {
      photoNos: shots.map((shot) => shot.photoNo),
      ...(label ? { label } : {}),
      ...(trimmed ? { text: trimmed } : {}),
      ...(reason ? { lateReason: reason } : {}),
    }
    register.mutate(
      { body, idempotencyKey: keyRef.current },
      {
        onSuccess: (result) => {
          keyRef.current = null
          useUiStore.getState().showToast(`추가 기록을 남겼어요 · 입주 ${result.dayN}일째`)
          navigate('/archive', { replace: true, state: { freshPhotoNos: body.photoNos } })
        },
        onError: (cause) => {
          const failure = toApiFailure(cause)
          if (failure.status && failure.status < 500) keyRef.current = null
          if (failure.code === 'ADDITION_PERIOD_ENDED') onEnded()
          else setError(failureText(failure))
        },
      },
    )
  }

  return (
    <TenantScreen>
      <AppBar title="추가 기록" onBack={() => navigate('/status')} />
      <div className="bj-pad">
        <div className="tc-deadline bj-mt8">
          <span>입주 {day}일째 · 덧붙이기 마지막 날</span>
          {record.additionDeadline ? <b>{formatDay(lastAdditionDay(record.additionDeadline).toISOString())}</b> : null}
        </div>
        <p className="bj-small bj-mt12">
          확정한 입주 기록은 그대로 두고, 이 사진은 <b style={{ color: 'var(--ink)' }}>추가 기록</b>으로 따로 붙어요.
        </p>

        <div className="bj-field bj-mt20">
          <span className="bj-field-label" id="add-space">어느 곳인가요?</span>
          <div className="bj-tags" role="group" aria-labelledby="add-space">
            {ALL_SPACES.map((code) => (
              <button
                key={code}
                type="button"
                className="bj-tag"
                aria-pressed={space === code}
                disabled={shots.length > 0 && space !== code}
                onClick={() => setSpace(code)}
              >
                {space === code ? <Icon name="check" /> : null}
                {SPACE_INFO[code].short}
              </button>
            ))}
          </div>
        </div>

        <div className="bj-field bj-mt20">
          <span className="bj-field-label">사진<em>앱 카메라로만</em></span>
          {shots.length > 0 ? (
            <ul className="tc-addlist" style={{ listStyle: 'none' }}>
              {shots.map((shot) => (
                <li key={shot.photoNo} className="tc-addrow">
                  <div className="bj-photo"><PhotoImage src={photoSrc(shot)} alt="추가로 찍은 사진" /></div>
                  <div className="tc-addrow-side">
                    <UploadBadge photo={{ upload: shot.state }} onRetry={() => retry(shot.photoNo)} />
                    <button type="button" className="tc-retake" onClick={() => void remove(shot.photoNo)}>
                      <Icon name="refresh" />
                      지우고 다시 찍기
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {full ? null : (
            <button type="button" className="tc-addshot bj-mt8" disabled={!space} onClick={() => setShooting(true)}>
              <Icon name="camera" />
              {shots.length > 0 ? '한 장 더 찍기' : space ? '눌러서 찍기' : '먼저 어느 곳인지 골라 주세요'}
            </button>
          )}
        </div>

        {shots.length > 0 ? (
          <>
            <div className="bj-field bj-mt16">
              <span className="bj-field-label" id="add-label">흠 이름표<em>하나만 눌러도 돼요</em></span>
              <div className="bj-tags" role="group" aria-labelledby="add-label">
                {DEFECT_LABELS.map((item) => (
                  <button key={item.value} type="button" className="bj-tag" aria-pressed={label === item.value} onClick={() => setLabel(label === item.value ? null : item.value)}>
                    {label === item.value ? <Icon name="check" /> : null}
                    {item.text}
                  </button>
                ))}
              </div>
            </div>
            <div className="bj-mt16">
              <TextArea label="어떤 흠인지 짧게" hint="선택" value={text} onChange={setText} maxLength={100} placeholder="예: 비 온 뒤 창틀 아래로 물이 샘" />
            </div>
            <div className="bj-field bj-mt16">
              <span className="bj-field-label" id="add-reason">늦게 남긴 까닭<em>선택</em></span>
              <div className="bj-tags" role="group" aria-labelledby="add-reason">
                {REASONS.map((item) => (
                  <button key={item} type="button" className="bj-tag" aria-pressed={reason === item} onClick={() => setReason(reason === item ? null : item)}>
                    {reason === item ? <Icon name="check" /> : null}
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : null}

        <div className="bj-mt12">
          <Note tone="plain" icon="eye">집주인 화면에도 "추가 기록 · 입주 {day}일째"로 따로 보여요</Note>
        </div>
        {error ? <div className="bj-mt12"><Note tone="danger" icon="alert" live>{error}</Note></div> : null}
        <div style={{ height: 16 }} />
      </div>
      <Dock hint={shots.length > 0 && !settled ? '사진이 올라가는 중이에요. 잠깐만 기다려 주세요' : undefined}>
        <Button disabled={!settled} loading={register.isPending} onClick={save}>추가 기록 남기기</Button>
      </Dock>
    </TenantScreen>
  )
}

function AddCamera({ code, count, onClose, onShot }: { code: SpaceCode; count: number; onClose: () => void; onShot: (processed: ProcessedPhoto) => void }) {
  const shooter = useCameraShooter()
  const { busy, ready, session } = shooter
  const shoot = async () => {
    const processed = await shooter.shoot()
    if (processed) onShot(processed)
  }
  return (
    <main className="tc-cam">
      <div className="tc-cam-top">
        <button type="button" className="bj-iconbtn" onClick={onClose} aria-label="닫기">
          <Icon name="x" />
        </button>
        <h1 className="tc-cam-title">추가 기록 · {SPACE_INFO[code].short}</h1>
        <span className="tc-cam-count" aria-label={`${count}장 찍음, 최대 ${PHOTO_LIMITS.perSpace}장`}>{count}/{PHOTO_LIMITS.perSpace}</span>
        <span style={{ width: 44 }} />
      </div>
      <CameraFinder shooter={shooter} tip="흠이 화면 가운데 오게 가까이" />
      <div className="tc-camctl">
        <div className="tc-shutrow">
          <span />
          <button type="button" className="tc-shutter" onClick={() => void shoot()} disabled={busy || (session.needsPreview && !ready)} aria-label="찍기">
            <span />
          </button>
          <span />
        </div>
      </div>
    </main>
  )
}
