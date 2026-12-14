import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { AppBar, Button, Chip, Dock, Icon, Loading, Note, PhotoImage, Sheet } from '@/components/common'
import TenantScreen from '@/layouts/TenantScreen'
import { toApiFailure } from '@/services/api/errors'
import { newIdempotencyKey } from '@/services/api/idempotency'
import type { SpaceCode } from '@/features/capture/spaces'
import { useConfirmMoveOut, useCurrentRecord, useProgressBoard, useSetMoveOutSpaceStatus } from '@/hooks/useTenantLate'
import { failureText } from '@/lib/errorText'
import { flawPhotos } from '@/lib/defects'
import { defectLabelName, sortSpaces, spaceName, spaceShortName } from '@/lib/labels'
import { formatDateValue } from '@/lib/dates'
import { kitchenAbsentAtMoveIn } from '@/lib/kitchen'
import { useUiStore } from '@/store'
import './capture.css'

/** T-16 퇴거 기록 진행판. 입주 때와 같은 공간을 같은 자리에서 다시 찍고 확정한다(촬영은 T-17) */
export default function MoveOutPage() {
  const navigate = useNavigate()
  const { record, isPending: recordPending } = useCurrentRecord()
  const board = useProgressBoard(record?.recordId, 'MOVE_OUT')
  const confirm = useConfirmMoveOut(record?.recordId)
  const setStatus = useSetMoveOutSpaceStatus(record?.recordId)
  const [sheet, setSheet] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef<string | null>(null)

  if (recordPending || (board.isPending && record)) return <Loading />

  if (!record || board.isError || !board.data) {
    return (
      <TenantScreen tabs sub>
        <AppBar title="퇴거 기록" onBack={() => navigate('/settings')} />
        <div className="bj-pad">
          <Note tone="danger" icon="alert" live>
            {board.isError ? failureText(toApiFailure(board.error)) : '입주 기록을 먼저 확정해 주세요'}
          </Note>
        </div>
      </TenantScreen>
    )
  }

  const data = board.data
  const hasMoveIn = (code: SpaceCode) =>
    (record.spaces.find((item) => item.spaceCode === code)?.photos ?? []).some((photo) => photo.phase === 'MOVE_IN')
  // 입주 때 흠을 남긴 곳을 앞으로(나머지 순서는 그대로)
  const inDefects = (code: SpaceCode) =>
    flawPhotos((() => {
      const found = record.spaces.find((item) => item.spaceCode === code)
      return { status: found?.status, photos: (found?.photos ?? []).filter((photo) => photo.phase === 'MOVE_IN') }
    })())
  // 퇴거 때 보여 줄 줄: 필수이거나, 입주 사진이 있거나, 이미 찍은 곳. 서버 목록에 빠진 필수 공간도 줄로 만든다
  const listed = data.spaces.filter((space) => space.required || space.filled || inDefects(space.spaceCode).length > 0 || hasMoveIn(space.spaceCode))
  const absent = data.missingRequired
    .filter((code) => !listed.some((space) => space.spaceCode === code))
    .map((code): (typeof data.spaces)[number] => ({ spaceCode: code, required: true, status: null, filled: false, photoCount: 0, photos: [] }))
  const spaces = sortSpaces([...listed, ...absent])
    .map((space, index) => ({ space, index, flawed: inDefects(space.spaceCode).length > 0 }))
    .sort((a, b) => Number(b.flawed) - Number(a.flawed) || a.index - b.index)
    .map((item) => item.space)
  const next = spaces.find((space) => !space.filled)
  const total = data.requiredTotal
  const noKitchenIn = kitchenAbsentAtMoveIn(record)
  const kitchenNone = (space: (typeof spaces)[number]) => space.spaceCode === 'KITCHEN' && space.filled && space.status === 'NOT_APPLICABLE'

  // 입주 때 "주방 없음"이었던 기록만 퇴거 때도 사진 없이 "주방 없음"으로 채울 수 있다(입주 화면과 같은 문구)
  const noKitchen = async () => {
    try {
      await setStatus.mutateAsync({ code: 'KITCHEN', status: 'NOT_APPLICABLE' })
      useUiStore.getState().showToast('주방 없음으로 채웠어요')
    } catch (cause) {
      useUiStore.getState().showToast(failureText(toApiFailure(cause)))
    }
  }

  const doConfirm = () => {
    setError(null)
    key.current = key.current ?? newIdempotencyKey()
    confirm.mutate(key.current, {
      onSuccess: () => {
        key.current = null
        setSheet(false)
        const first = spaces[0]?.spaceCode
        navigate(first ? `/compare/${first}` : '/archive', { replace: true })
      },
      onError: (e) => {
        const failure = toApiFailure(e)
        if (failure.status && failure.status < 500) key.current = null
        setError(failureText(failure))
      },
    })
  }

  return (
    <TenantScreen sub>
      <div className="bj-head">
        <div className="bj-eyebrow">퇴거 기록 · 확정 전</div>
        <h1 className="bj-head-addr">{record.address}</h1>
        <div className="bj-meta">
          {record.moveOutDate ? <Chip icon="cal">퇴거 {formatDateValue(record.moveOutDate.slice(0, 10))}</Chip> : null}
          <Chip tone="navy" icon="lock">입주 기록은 그대로 잠겨 있어요</Chip>
        </div>
        <div className="tc-progress">
          <div className="tc-progress-label">
            <b>
              필수 {total}곳 중 <em>{data.requiredFilledCount}곳</em> 찍었어요
            </b>
          </div>
          <div className="bj-segs" style={{ gridTemplateColumns: `repeat(${total}, 1fr)` }} role="img" aria-label={`필수 ${total}곳 중 ${data.requiredFilledCount}곳 완료`}>
            {Array.from({ length: total }, (_, index) => (
              <span key={index} className={`bj-seg${index < data.requiredFilledCount ? ' bj-seg-on' : ''}`} />
            ))}
          </div>
        </div>
      </div>
      <div className="bj-pad">
        <h2 className="bj-sect-title bj-mt12">입주 때 흠을 남긴 곳부터</h2>
        <ul className="bj-spaces">
          {spaces.map((space) => {
            const isNext = next?.spaceCode === space.spaceCode
            const thumb = space.photos[0]?.thumbnail.url
            const flaws = inDefects(space.spaceCode)
            return (
              <li key={space.spaceCode}>
                <button
                  type="button"
                  className={`bj-spacebtn${isNext ? ' bj-spacebtn-next' : ''}`}
                  onClick={() => navigate(`/moveout/shoot/${space.spaceCode}`)}
                  aria-label={`${spaceName(space.spaceCode)} ${space.filled ? '찍음' : '아직 안 찍음'}`}
                >
                  <span className="bj-thumb bj-thumb-lg">{thumb ? <PhotoImage src={thumb} alt="" /> : <Icon name="camera" />}</span>
                  <span>
                    <span className="bj-nm" style={{ display: 'block' }}>{spaceName(space.spaceCode)}</span>
                    <span className="bj-pt" style={{ display: 'block' }}>
                      {flaws.length > 0
                        ? `입주 때 ${flaws.map((photo) => defectLabelName(photo.label)).join(', ')}`
                        : space.spaceCode === 'KITCHEN' && noKitchenIn
                          ? '입주 때 주방 없음'
                          : '입주 때 흠 없음'}
                    </span>
                    <span className="bj-st">
                      {kitchenNone(space) ? (
                        <Chip tone="ok" icon="check">주방 없음</Chip>
                      ) : space.filled ? (
                        <Chip tone="ok" icon="check">퇴거 사진 {space.photoCount}장</Chip>
                      ) : (
                        <Chip>입주 사진과 맞춰 찍기</Chip>
                      )}
                      {space.required ? <Chip>필수</Chip> : null}
                      {isNext ? <Chip tone="navy">다음</Chip> : null}
                    </span>
                  </span>
                  {space.filled ? (
                    <span className="bj-mark-ok" aria-hidden="true">
                      <Icon name="check" />
                    </span>
                  ) : (
                    <span className="bj-mark-empty" aria-hidden="true" />
                  )}
                </button>
              </li>
            )
          })}
        </ul>
        <div style={{ height: 16 }} />
      </div>
      {next ? (
        <Dock>
          <Button icon="camera" onClick={() => navigate(`/moveout/shoot/${next.spaceCode}`)}>
            {spaceShortName(next.spaceCode)} 찍기
          </Button>
          {next.spaceCode === 'KITCHEN' && noKitchenIn ? (
            <Button variant="ghost" loading={setStatus.isPending} onClick={() => void noKitchen()}>
              주방 없음
            </Button>
          ) : null}
        </Dock>
      ) : (
        <Dock hint={data.canConfirm ? '확정 뒤에는 고칠 수 없어요' : `아직 ${data.missingRequired.length}곳을 못 찍었어요`}>
          <Button icon="lock" disabled={!data.canConfirm} onClick={() => setSheet(true)}>
            퇴거 기록 확정하고 비교 보기
          </Button>
        </Dock>
      )}
      {sheet ? (
        <Sheet title="퇴거 기록을 확정할까요?" onClose={() => (confirm.isPending ? undefined : setSheet(false))}>
          <div className="bj-pad">
            <p className="bj-small">확정하면 퇴거 사진은 고칠 수 없게 잠겨요. 입주 기록과 나란히 비교해 볼 수 있어요.</p>
            {error ? (
              <div className="bj-mt12">
                <Note tone="danger" icon="alert" live>
                  {error}
                </Note>
              </div>
            ) : null}
            <div className="bj-dialog-actions">
              <Button loading={confirm.isPending} onClick={doConfirm}>
                {confirm.isPending ? '확정하는 중' : '확정하기'}
              </Button>
              <Button variant="ghost" disabled={confirm.isPending} onClick={() => setSheet(false)}>
                더 찍을게요
              </Button>
            </div>
          </div>
        </Sheet>
      ) : null}
    </TenantScreen>
  )
}
