import { useNavigate } from 'react-router'
import { AppBar, Button, Chip, Dock, Icon, Loading, Note } from '@/components/common'
import TenantScreen from '@/layouts/TenantScreen'
import { failureMessage } from '@/features/capture/messages'
import {
  defectCount,
  spaceDefectCount,
  isFilled,
  nextRequiredSpace,
  requiredFilledCount,
  spaceOf,
  totalPhotoCount,
} from '@/features/capture/selectors'
import { formatMonthDay, formatYmd } from '@/features/capture/format'
import { OPTIONAL_SPACES, REQUIRED_SPACES, SPACE_INFO, canBeNotApplicable, type SpaceCode } from '@/features/capture/spaces'
import { uploadDraftPhoto } from '@/hooks/tenant/usePhotoUpload'
import { useProgressBoard, useSetSpaceStatus } from '@/hooks/tenant/useTenantApi'
import { useMyRecords } from '@/hooks/useTenantLate'
import { toApiFailure } from '@/services/api/errors'
import { useUiStore } from '@/store'
import { useDraftStore } from '@/store/draftStore'
import { SpaceThumb, UploadBadge } from './parts'
import './capture.css'

function SpaceRow({ code, next, onOpen }: { code: SpaceCode; next: boolean; onOpen: () => void }) {
  const info = SPACE_INFO[code]
  const space = useDraftStore((state) => spaceOf(state.spaces, code))
  const filled = isFilled(space)
  const first = space.photos[0]
  const defects = spaceDefectCount(space)
  const unsettled = space.photos.filter((p) => p.upload !== 'uploaded')
  return (
    <li>
      <button type="button" className={`tc-space${next ? ' tc-space-next' : ''}`} onClick={onOpen} aria-label={`${info.name} ${filled ? '채움' : '비어 있음'}`}>
        <SpaceThumb photo={first} count={space.photos.length} notApplicable={space.status === 'NOT_APPLICABLE'} />
        <div>
          <div className="tc-space-name">{info.name}</div>
          <div className="tc-space-parts">{info.parts}</div>
          <div className="tc-space-st">
            {space.status === 'NOT_APPLICABLE' ? <Chip>{code === 'KITCHEN' ? '주방 없음' : '해당 없음'}</Chip> : null}
            {space.status === 'NO_DEFECT' ? <Chip tone="ok" icon="check">흠 없음</Chip> : null}
            {space.status === 'DEFECT' ? <Chip tone="flaw" icon="flaw">흠 {defects}건</Chip> : null}
            {space.status === null ? <Chip>{space.photos.length > 0 ? '흠 여부를 골라 주세요' : '비어 있음'}</Chip> : null}
            {unsettled.length > 0 ? <Chip tone={unsettled.some((p) => p.upload === 'mismatch') ? 'red' : 'flaw'} icon="alert">사진 확인 필요</Chip> : null}
          </div>
        </div>
        {filled ? (
          <span className="tc-mark-ok" aria-hidden="true"><Icon name="check" /></span>
        ) : (
          <span className="tc-mark-empty" aria-hidden="true" />
        )}
      </button>
    </li>
  )
}

/** T-04 입주 기록 진행판: 공간 목록, 다음에 찍을 곳, 이어 하기 */
export default function BoardPage() {
  const navigate = useNavigate()
  const recordId = useDraftStore((state) => state.recordId)
  const house = useDraftStore((state) => state.house)
  const spaces = useDraftStore((state) => state.spaces)
  const confirmation = useDraftStore((state) => state.confirmation)
  const hydratedFor = useDraftStore((state) => state.hydratedFor)
  const board = useProgressBoard(recordId)
  const setStatus = useSetSpaceStatus(recordId)
  // 이 기기에 이어 할 기록이 없을 때만, 이미 확정한 기록이 있는지 서버 목록으로 확인한다
  const myRecords = useMyRecords(!recordId)

  if (!recordId) {
    if (myRecords.isPending && myRecords.fetchStatus !== 'idle') return <Loading />
    if (myRecords.data?.records.some((record) => record.moveInConfirmedAt)) {
      return (
        <TenantScreen tabs sub>
          <AppBar title="입주 기록" onBack={() => navigate('/status')} />
          <div className="bj-pad bj-mt16">
            <Note icon="check">입주 기록은 이미 확정했어요. 확정한 기록은 모아 보기에서 볼 수 있어요.</Note>
            <div className="bj-mt16"><Button onClick={() => navigate('/archive')}>기록 모아 보기</Button></div>
          </div>
        </TenantScreen>
      )
    }
    return (
      <main className="bj-page">
        <div className="bj-pad bj-mt32">
          <Note tone="warn" icon="alert">아직 시작한 입주 기록이 없어요. 입주 정보부터 적어 주세요.</Note>
          <div className="bj-mt16"><Button onClick={() => navigate('/house')}>입주 정보 적기</Button></div>
        </div>
      </main>
    )
  }
  if (!hydratedFor && board.isPending) return <Loading text="기록을 불러오는 중이에요" />
  if (!hydratedFor && board.isError) {
    return (
      <main className="bj-page">
        <div className="bj-pad bj-mt32">
          <Note tone="danger" icon="alert" live>{failureMessage(toApiFailure(board.error))}</Note>
          <div className="bj-mt16"><Button onClick={() => void board.refetch()}>다시 시도</Button></div>
        </div>
      </main>
    )
  }

  const done = requiredFilledCount(spaces)
  const next = nextRequiredSpace(spaces)
  const optionalOpen = done >= REQUIRED_SPACES.length - 1
  const retryAll = () => {
    for (const space of Object.values(spaces)) {
      space?.photos.filter((p) => p.upload === 'pending').forEach((p) => void uploadDraftPhoto(p.photoNo))
    }
  }
  const hasPending = Object.values(spaces).some((s) => s?.photos.some((p) => p.upload === 'pending'))
  const markNotApplicable = async (code: SpaceCode) => {
    try {
      await setStatus.mutateAsync({ code, status: 'NOT_APPLICABLE' })
    } catch (cause) {
      useUiStore.getState().showToast(failureMessage(toApiFailure(cause)))
    }
  }

  return (
    <main className="bj-page bj-page-sub">
      <div className="bj-view">
        <div className="bj-head">
          <div className="bj-eyebrow">{confirmation ? '입주 기록 · 확정됨' : '입주 기록 · 확정 전'}</div>
          <h1 className="bj-head-addr">{house?.address ?? '내 집'}</h1>
          <div className="bj-meta">
            {house ? <Chip icon="cal">입주 {formatYmd(house.moveInDate)}</Chip> : null}
            <Chip tone="navy" icon="lock">찍는 대로 계정에 보관</Chip>
          </div>
          <div className="tc-progress">
            <div className="tc-progress-label">
              <b>필수 4곳 중 <em>{done}곳</em> 채움</b>
              <span className="bj-tiny">사진 {totalPhotoCount(spaces)}장 · 흠 {defectCount(spaces)}건</span>
            </div>
            <div className="tc-segs" aria-hidden="true">
              {REQUIRED_SPACES.map((code, index) => (
                <span key={code} className={`tc-seg${index < done ? ' tc-seg-on' : ''}`} />
              ))}
            </div>
          </div>
        </div>

        <button type="button" className="tc-guidelink" onClick={() => navigate('/guide')}>
          <Icon name="info" />
          <b>먼저 볼 곳 6가지 다시 보기</b>
          <Icon name="right" />
        </button>

        {hasPending ? (
          <div className="bj-sect">
            <Note tone="warn" icon="alert" live>
              아직 올라가지 않은 사진이 있어요.{' '}
              <button type="button" className="tc-retry" onClick={retryAll}>모두 다시 올리기</button>
            </Note>
          </div>
        ) : null}

        <section className="bj-sect" aria-labelledby="req-title">
          <h2 id="req-title" className="bj-sect-title">필수 4곳<span className="bj-tiny">어느 곳이든 먼저 찍어도 돼요</span></h2>
          <ul className="tc-spaces">
            {REQUIRED_SPACES.map((code) => (
              <SpaceRow key={code} code={code} next={next === code} onOpen={() => navigate(`/record/shoot/${code}`)} />
            ))}
          </ul>
          {Object.values(spaces).flatMap((s) => s?.photos ?? []).some((p) => p.upload === 'pending' || p.upload === 'mismatch') ? (
            <ul className="bj-mt8" style={{ listStyle: 'none' }}>
              {Object.values(spaces)
                .flatMap((s) => s?.photos ?? [])
                .filter((p) => p.upload === 'pending' || p.upload === 'mismatch')
                .map((photo) => (
                  <li key={photo.photoNo} className="bj-row bj-mt4">
                    <span className="bj-small">{SPACE_INFO[photo.spaceCode].short}</span>
                    <UploadBadge photo={photo} onRetry={() => void uploadDraftPhoto(photo.photoNo)} />
                  </li>
                ))}
            </ul>
          ) : null}
        </section>

        <section className="bj-sect" style={{ paddingBottom: 20 }} aria-labelledby="opt-title">
          <h2 id="opt-title" className="bj-sect-title">더 남길 곳 (선택)</h2>
          {optionalOpen ? (
            <>
              <Note icon="sparkle">
                {done >= REQUIRED_SPACES.length ? '필수 4곳을 모두 채웠어요. 더 남길 곳이 있나요?' : '3곳을 채웠어요. 창문도 남겨 둘까요?'}
              </Note>
              <ul className="tc-optbox">
                {OPTIONAL_SPACES.map((code) => {
                  const info = SPACE_INFO[code]
                  const space = spaceOf(spaces, code)
                  return (
                    <li key={code} className="tc-optrow">
                      <div>
                        <b>{info.name}</b>
                        <div className="bj-tiny">{info.parts}</div>
                      </div>
                      {isFilled(space) ? (
                        <Chip tone="ok" icon="check">{space.status === 'NOT_APPLICABLE' ? '해당 없음' : '채움'}</Chip>
                      ) : (
                        <span className="tc-acts">
                          {canBeNotApplicable(code) ? (
                            <Button small variant="line" loading={setStatus.isPending && setStatus.variables?.code === code} onClick={() => void markNotApplicable(code)}>
                              해당 없음
                            </Button>
                          ) : null}
                          <Button small variant="secondary" onClick={() => navigate(`/record/shoot/${code}`)}>찍기</Button>
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <div className="tc-collapsed">
              <span>창문은 필수 4곳 중 3곳을 채운 뒤에 권해 드려요</span>
              <Icon name="lock" />
            </div>
          )}
        </section>

        {confirmation ? (
          <div className="bj-pad bj-mt12">
            <Note icon="lock">
              입주 기록은 {formatMonthDay(confirmation.confirmedAt)}에 잠갔어요. 집주인에게 알리거나 사진을 덧붙일 수 있어요.
            </Note>
          </div>
        ) : null}
        <div style={{ height: 24 }} />
      </div>

      {confirmation ? (
        <Dock hint="확정된 기록은 바꿀 수 없어요">
          <Button icon="share" onClick={() => navigate('/share')}>집주인에게 알리기</Button>
          <Button variant="ghost" onClick={() => navigate('/moveout')}>퇴거 기록 시작</Button>
        </Dock>
      ) : next ? (
        <Dock hint={<>다음은 <b style={{ color: 'var(--ink)' }}>{SPACE_INFO[next].short}</b>예요</>}>
          <Button icon="camera" onClick={() => navigate(`/record/shoot/${next}`)}>{SPACE_INFO[next].short} 찍기</Button>
        </Dock>
      ) : (
        <Dock hint="필수 4곳을 모두 채웠어요">
          <Button onClick={() => navigate('/record/review')}>최종확인으로</Button>
        </Dock>
      )}
    </main>
  )
}
