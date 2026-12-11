import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AppBar, Button, Dock, Icon, Loading, Note, PhotoImage, Sheet } from '@/components/common'
import { responseErrorText, useResponseSender } from '@/hooks/useResponseSender'
import { toApiFailure, useSharedRecord } from '@/hooks/useLandlord'
import { flawPhotos } from '@/lib/defects'
import { defectLabelName, REQUIRED_SPACES, spaceName } from '@/lib/labels'
import { isWellFormedLinkToken } from '@/lib/linkToken'
import { answeredCount, currentResponse, respondableSpaces } from '@/lib/responses'
import { useUiStore } from '@/store'
import type { DeliverySchemas } from '@/types/api'
import BlockedNotice from './BlockedNotice'
import OpinionSheet from './OpinionSheet'

type SpaceCode = DeliverySchemas['SpaceCode']
type Panel = { kind: 'opinion'; space: SpaceCode } | { kind: 'change'; space: SpaceCode } | null

/** L-04 확인·다른 의견. 공간마다 "받아 보았어요"(내용 동의 아님) 또는 "다른 의견" */
export default function RespondPage() {
  const { linkToken = '' } = useParams()
  const navigate = useNavigate()
  const wellFormed = isWellFormedLinkToken(linkToken)
  const record = useSharedRecord(linkToken, wellFormed)
  const sender = useResponseSender(linkToken)
  const showToast = useUiStore((state) => state.showToast)
  const [panel, setPanel] = useState<Panel>(null)

  const failure = record.isError ? toApiFailure(record.error) : null
  useEffect(() => {
    if (failure?.status === 401) navigate(`/l/${linkToken}`, { replace: true })
  }, [failure, linkToken, navigate])

  if (!wellFormed || failure?.code === 'LINK_UNAVAILABLE') return <BlockedNotice kind="unavailable" />
  if (failure?.code === 'LINK_BOUND_TO_OTHER_ACCOUNT') return <BlockedNotice kind="other-account" />
  if (record.isPending || failure?.status === 401) return <Loading />
  if (failure || !record.data) {
    return (
      <div className="bj-pad bj-mt24">
        <Note tone="danger" icon="alert" live>
          {failure?.message ?? '잠시 뒤에 다시 시도해 주세요'}
        </Note>
      </div>
    )
  }

  const data = record.data
  const targets = respondableSpaces(data.firstRecord)
  const lines = data.myResponses
  const done = answeredCount(targets, lines)
  const left = targets.length - done
  const errorText = responseErrorText(sender.error)
  const target = (space: SpaceCode): DeliverySchemas['ResponseTarget'] => ({ scope: 'ITEM', section: 'FIRST', spaceCode: space })

  const acknowledge = async (space: SpaceCode) => {
    const ok = await sender.send({ target: target(space), kind: 'ACKNOWLEDGED' })
    if (ok) setPanel(null)
  }
  const acknowledgeAll = async () => {
    // 먼저 응답한 곳(다른 의견 포함)은 건드리지 않도록, 아직 응답이 없는 공간만 하나씩 보낸다
    const remaining = targets.filter((space) => !currentResponse(lines, space.spaceCode))
    const ok = await sender.sendEach(
      remaining.map((space) => ({ target: target(space.spaceCode), kind: 'ACKNOWLEDGED' as const })),
    )
    if (ok) showToast('남은 곳을 받아 보았어요로 남겼어요')
  }
  const closePanel = () => {
    sender.clearError()
    setPanel(null)
  }

  return (
    <>
      <AppBar title="확인 남기기" onBack={() => navigate(`/l/${linkToken}/record`)} backLabel="기록으로 돌아가기" />
      <div className="bj-pad">
        <Note>&quot;받아 보았어요&quot;는 받아 보았다는 뜻이에요. 내용에 동의한다는 뜻이 아니에요</Note>
      </div>
      {!data.respondEnabled ? (
        <div className="bj-pad bj-mt12">
          <Note tone="warn" live>
            내 기록을 미리 보는 중이라 응답은 남길 수 없어요
          </Note>
        </div>
      ) : null}
      {errorText && panel === null ? (
        <div className="bj-pad bj-mt12">
          <Note tone="danger" icon="alert" live>
            {errorText}
          </Note>
        </div>
      ) : null}
      {REQUIRED_SPACES.map((code) => {
        const space = data.firstRecord.find((item) => item.spaceCode === code)
        if (!space) return null
        const name = spaceName(code)
        if (space.status === 'NOT_APPLICABLE') {
          return (
            <section className="bj-card bj-card-pad bj-respond-card" key={code} aria-label={name}>
              <div className="bj-locked">
                <span className="bj-thumb bj-thumb-md"><Icon name="x" /></span>
                <div style={{ flex: 1 }}>
                  <b>{name}</b>
                  <div className="bj-tiny">{code === 'KITCHEN' ? '주방 없음' : '해당 없음'} · 응답하지 않아도 돼요</div>
                </div>
              </div>
            </section>
          )
        }
        const current = currentResponse(lines, code)
        const flaws = flawPhotos(space)
        const first = space.photos[0]
        return (
          <section className="bj-card bj-card-pad bj-respond-card" key={code} aria-label={name}>
            <div className="bj-locked">
              <span className="bj-thumb bj-thumb-md">
                <PhotoImage src={first?.thumbnail.url} alt={`${name} 사진`} />
              </span>
              <div style={{ flex: 1 }}>
                <b>{name}</b>
                <div className="bj-tiny">{flaws.length > 0 ? flaws.map((photo) => defectLabelName(photo.label)).join(', ') : space.status === 'DEFECT' ? '흠 있음' : '흠 없음'}</div>
              </div>
            </div>
            {current ? (
              <>
                <div className="bj-ansdone">
                  <span className="bj-ansdone-text">
                    <Icon name={current.kind === 'ACKNOWLEDGED' ? 'check' : 'msg'} />
                    <b>{current.kind === 'ACKNOWLEDGED' ? '받아 보았어요' : '다른 의견을 남겼어요'}</b>
                    {current.kind === 'ACKNOWLEDGED' ? <span className="bj-tiny">내용 동의 아님</span> : null}
                  </span>
                  <button type="button" className="bj-link-btn" disabled={!data.respondEnabled} onClick={() => setPanel({ kind: 'change', space: code })} aria-label={`${name} 응답 바꾸기`}>
                    바꾸기
                  </button>
                </div>
                {current.kind === 'OBJECTION' && current.text ? <p className="bj-quote">“{current.text}”</p> : null}
              </>
            ) : (
              <div className="bj-ansrow">
                <Button variant="line" disabled={!data.respondEnabled} loading={sender.isPending && panel === null} onClick={() => void acknowledge(code)} aria-label={`${name} 받아 보았어요`}>
                  받아 보았어요
                </Button>
                <Button variant="line" disabled={!data.respondEnabled} onClick={() => setPanel({ kind: 'opinion', space: code })} aria-label={`${name} 다른 의견 남기기`}>
                  다른 의견 남기기
                </Button>
              </div>
            )}
          </section>
        )
      })}
      <div style={{ height: 24 }} />
      <Dock hint={`필수 ${REQUIRED_SPACES.length}곳 중 ${done}곳 응답`}>
        {left > 0 ? (
          <Button disabled={!data.respondEnabled} loading={sender.isPending && panel === null} onClick={() => void acknowledgeAll()}>
            남은 {left}곳 모두 받아 보았어요
          </Button>
        ) : (
          <Button onClick={() => navigate(`/l/${linkToken}/done`)}>응답 마치기</Button>
        )}
      </Dock>

      {panel?.kind === 'change' ? (
        <Sheet title={`${spaceName(panel.space)} · 응답 바꾸기`} onClose={closePanel}>
          <p className="bj-small bj-mt4">지금 응답은 지워지지 않고 &quot;이전&quot;으로 남아요</p>
          {errorText ? (
            <div className="bj-mt12">
              <Note tone="danger" icon="alert" live>
                {errorText}
              </Note>
            </div>
          ) : null}
          <div className="bj-opt-list">
            <Button variant="line" loading={sender.isPending} onClick={() => void acknowledge(panel.space)}>
              받아 보았어요
            </Button>
            <Button variant="line" onClick={() => setPanel({ kind: 'opinion', space: panel.space })}>
              다른 의견 남기기
            </Button>
            <Button variant="ghost" onClick={closePanel}>
              그대로 두기
            </Button>
          </div>
        </Sheet>
      ) : null}
      {panel?.kind === 'opinion' ? (
        <OpinionSheet
          linkToken={linkToken}
          spaceTitle={spaceName(panel.space)}
          sending={sender.isPending}
          errorText={errorText}
          onClose={closePanel}
          onSubmit={async ({ text, photoKeys }) => {
            const ok = await sender.send({
              target: target(panel.space),
              kind: 'OBJECTION',
              text,
              ...(photoKeys.length > 0 ? { photoKeys } : {}),
            })
            if (ok) {
              setPanel(null)
              showToast('다른 의견을 남겼어요')
            }
          }}
        />
      ) : null}
    </>
  )
}

