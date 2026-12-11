import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Chip, Icon, Loading, Note, Sheet } from '@/components/common'
import TenantScreen from '@/layouts/TenantScreen'
import { toApiFailure } from '@/services/api/errors'
import { useCurrentRecord, useLandlordStatus, useReissueLink, useUnbindViewer } from '@/hooks/useTenantLate'
import { failureText } from '@/lib/errorText'
import { formatDateTime, formatDay, formatTime } from '@/lib/dates'
import { spaceShortName, sortSpaces } from '@/lib/labels'
import { responseForSpace } from '@/lib/landlordResponse'
import { useUiStore } from '@/store'
import type { DeliverySchemas } from '@/types/api'

type Stage = DeliverySchemas['LandlordStage']
type StatusResponse = DeliverySchemas['LandlordStatusResponse']

/** 6단계 → 3칸(보냄·열람·응답)과 한 줄 문구(dev-plan N-08). 앞 칸까지 색이 채워진다 */
const STAGE_INDEX: Record<Stage, number> = {
  NOT_SENT: 0,
  SENT_NOT_VIEWED: 1,
  VIEWED_AWAITING: 2,
  VIEWED_NO_RESPONSE: 2,
  ACKNOWLEDGED: 3,
  OBJECTED: 3,
}

export function stageText(status: Pick<StatusResponse, 'stage' | 'stageDayN'>): string {
  switch (status.stage) {
    case 'NOT_SENT':
      return '아직 안 보냄'
    case 'SENT_NOT_VIEWED':
      return '보냄 · 아직 열람 안 함'
    case 'VIEWED_AWAITING':
      return status.stageDayN ? `열람함 · 응답 기다리는 중 (열람 ${status.stageDayN}일째)` : '열람함 · 응답 기다리는 중'
    case 'VIEWED_NO_RESPONSE':
      return '열람함 · 응답 없음'
    case 'ACKNOWLEDGED':
      return '링크를 연 계정이 받아 보았어요'
    case 'OBJECTED':
      return '다른 의견이 있어요'
  }
}

function Track({ status }: { status: StatusResponse }) {
  const reached = STAGE_INDEX[status.stage]
  const lastResponse = [...status.responses].sort((a, b) => a.respondedAt.localeCompare(b.respondedAt)).pop()
  const nodes = [
    { name: '보냄', at: status.lastSentAt },
    { name: '열람', at: status.firstViewedAt },
    { name: '응답', at: lastResponse?.respondedAt },
  ]
  const width = reached <= 1 ? 0 : reached === 2 ? 33.3 : 66.7
  return (
    <ol className="bj-track" aria-label="집주인 상태 3단계">
      <span className="bj-track-bar" style={{ width: `${width}%` }} aria-hidden="true" />
      {nodes.map((node, index) => {
        const done = index + 1 <= reached
        const current = index + 1 === reached && reached < 3
        return (
          <li key={node.name} className={`bj-tnode${done ? (current ? ' bj-tnode-cur' : ' bj-tnode-done') : ''}`} aria-current={current ? 'step' : undefined}>
            <span className="bj-tnode-dot" aria-hidden="true">
              {done && !current ? <Icon name="check" /> : null}
            </span>
            {node.name}
            <small>{node.at && done ? formatTime(node.at) : ' '}</small>
            <span className="bj-sr-only">{done ? (current ? '지금 이 단계' : '지남') : '아직'}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** T-11 집주인 상태. 보냄 → 열람 → 응답 3칸과 공간별 응답, 링크 고치기, 집주인 화면 미리 보기 */
export default function StatusPage() {
  const navigate = useNavigate()
  const showToast = useUiStore((state) => state.showToast)
  const { record, isPending: recordPending, isError: recordError } = useCurrentRecord()
  const status = useLandlordStatus(record?.recordId)
  const reissue = useReissueLink(record?.recordId)
  const unbind = useUnbindViewer(record?.recordId)
  const [troubleOpen, setTroubleOpen] = useState(false)
  const [confirmReissue, setConfirmReissue] = useState(false)
  const [fixError, setFixError] = useState<string | null>(null)

  if (recordPending || (status.isPending && record)) return <Loading />

  if (recordError || !record) {
    return (
      <TenantScreen tabs sub>
        <div className="bj-pad bj-mt24">
          <Note tone="warn" live>
            불러올 입주 기록이 없어요. 입주 기록을 먼저 확정해 주세요
          </Note>
        </div>
      </TenantScreen>
    )
  }

  const data = status.data
  const stage = data?.stage
  const lines = data ? sortSpaces(record.spaces.filter((space) => space.status !== 'NOT_APPLICABLE')) : []
  const answered = data?.responses ?? []
  const thumbs = record.spaces.filter((space) => space.filled && space.photos[0])

  const closeTrouble = () => {
    setTroubleOpen(false)
    setConfirmReissue(false)
    setFixError(null)
  }

  const onUnbind = () => {
    setFixError(null)
    unbind.mutate(undefined, {
      onSuccess: () => {
        closeTrouble()
        showToast('열람 계정을 풀었어요')
      },
      onError: (error) => setFixError(failureText(toApiFailure(error))),
    })
  }
  const onReissue = () => {
    setFixError(null)
    reissue.mutate(undefined, {
      onSuccess: () => {
        closeTrouble()
        showToast('새 링크를 만들었어요. 새 링크를 다시 보내 주세요')
        navigate('/share')
      },
      onError: (error) => setFixError(failureText(toApiFailure(error))),
    })
  }

  return (
    <TenantScreen tabs sub>
      <div className="bj-head" style={{ paddingBottom: 14 }}>
        <p className="bj-eyebrow">입주 기록 · 확정됨</p>
        <p className="bj-head-addr">{record.address}</p>
        {record.additionOpen && record.additionDeadline ? (
          <div className="bj-addline bj-mt12">
            <Icon name="plus" />
            <b>{formatDay(record.additionDeadline)}까지 사진을 덧붙일 수 있어요</b>
          </div>
        ) : null}
      </div>
      <div className="bj-pad bj-mt12">
        <section className="bj-statuscard" aria-label="집주인 상태">
          <div className="bj-statuscard-lbl">
            <h2 style={{ fontSize: 'inherit' }}>집주인 상태</h2>
            <button type="button" className="bj-link-btn" style={{ fontSize: 12.5 }} onClick={() => void status.refetch()} aria-label="집주인 상태 새로 고침">
              {status.isFetching ? '새로 고치는 중' : '새로 고침'}
            </button>
          </div>
          {status.isError ? (
            <div className="bj-mt12">
              <Note tone="danger" icon="alert" live>
                {failureText(toApiFailure(status.error))}
              </Note>
            </div>
          ) : null}
          {data && stage ? (
            <>
              <p className="bj-statuscard-now">{stageText(data)}</p>
              {stage === 'NOT_SENT' ? (
                <>
                  <p className="bj-small bj-mt8">집주인에게 링크를 보내면 열람 여부가 여기에 보여요.</p>
                  <div className="bj-mt12">
                    <Button icon="share" onClick={() => navigate('/share')}>
                      보내기
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Track status={data} />
                  {data.lastSentAt ? <p className="bj-tiny bj-mt12">{formatDateTime(data.lastSentAt)}에 보냈다고 남김</p> : null}
                  {STAGE_INDEX[stage] >= 2 ? (
                    <p className="bj-tiny bj-mt8">링크를 연 카카오 계정이 열람함 (실제 집주인인지는 확인하지 않음)</p>
                  ) : null}
                  {stage === 'VIEWED_NO_RESPONSE' ? <p className="bj-tiny bj-mt8">응답이 없다고 해서 동의했다는 뜻은 아니에요</p> : null}
                  {data.otherAccountAttempts.length > 0 ? (
                    <div className="bj-mt12">
                      <Note tone="warn" icon="alert">
                        다른 카카오 계정이 링크를 열려고 했어요({data.otherAccountAttempts.length}번). 집주인이 아닌 사람이 먼저 열었다면 아래 &quot;링크에 문제가 있나요?&quot;에서 풀 수 있어요
                      </Note>
                    </div>
                  ) : null}
                  {answered.length > 0 ? (
                    <>
                      <ul className="bj-resp" aria-label="공간별 응답">
                        {lines.map((space) => {
                          const line = responseForSpace(answered, space.spaceCode)
                          return (
                            <li key={space.spaceCode}>
                              <b>{spaceShortName(space.spaceCode)}</b>
                              {line ? (
                                line.kind === 'ACKNOWLEDGED' ? (
                                  <Chip tone="navy" icon="check">
                                    받아 보았어요
                                  </Chip>
                                ) : (
                                  <Chip tone="flaw" icon="msg">
                                    다른 의견
                                  </Chip>
                                )
                              ) : (
                                <Chip>응답 없음</Chip>
                              )}
                              {line?.kind === 'OBJECTION' && line.text ? <p>“{line.text}”</p> : null}
                            </li>
                          )
                        })}
                      </ul>
                      <p className="bj-tiny bj-mt8">받아 보았어요는 내용에 동의한다는 뜻이 아니에요</p>
                    </>
                  ) : null}
                  <div className="bj-statuscard-acts">
                    <Button small variant="line" icon="share" onClick={() => navigate('/share')}>
                      다시 보내기
                    </Button>
                    <Button small variant="secondary" icon="eye" onClick={() => navigate('/status/preview')}>
                      집주인 화면 보기
                    </Button>
                  </div>
                  <button type="button" className="bj-trouble" onClick={() => setTroubleOpen(true)}>
                    링크에 문제가 있나요?
                  </button>
                </>
              )}
            </>
          ) : null}
        </section>

        <button type="button" className="bj-card bj-card-pad bj-mt12" style={{ display: 'block', width: '100%', textAlign: 'left' }} onClick={() => navigate('/archive')}>
          <div className="bj-locked">
            <span className="bj-locked-ic">
              <Icon name="lock" />
            </span>
            <div style={{ flex: 1 }}>
              <b style={{ fontSize: 15 }}>내 입주 기록</b>
              <div className="bj-tiny">
                {record.moveInConfirmedAt ? `${formatDateTime(record.moveInConfirmedAt)} 확정 · 고칠 수 없게 잠김` : '아직 확정하지 않았어요'}
              </div>
            </div>
            <Icon name="right" />
          </div>
          {thumbs.length > 0 ? (
            <div className="bj-row bj-row-wrap bj-mt12" aria-hidden="true">
              {thumbs.map((space) => (
                <span className="bj-thumb bj-thumb-md" key={space.spaceCode}>
                  <img src={space.photos[0]?.thumbnail.url} alt="" />
                </span>
              ))}
            </div>
          ) : null}
        </button>
        {record.additionOpen && record.additionDeadline ? (
          <div className="bj-card bj-card-pad bj-mt12">
            <div className="bj-locked">
              <span className="bj-locked-ic">
                <Icon name="plus" />
              </span>
              <div style={{ flex: 1 }}>
                <b style={{ fontSize: 15 }}>살아 보니 보이는 흠</b>
                <div className="bj-tiny">{formatDay(record.additionDeadline)}까지 사진을 덧붙일 수 있어요</div>
              </div>
              <Button small variant="secondary" onClick={() => navigate('/archive/add')}>
                덧붙이기
              </Button>
            </div>
          </div>
        ) : null}
        <div style={{ height: 16 }} />
      </div>

      {troubleOpen ? (
        <Sheet title="링크에 문제가 있나요?" onClose={closeTrouble}>
          <ul className="bj-lines bj-lines-flat bj-mt12" style={{ padding: '0 12px' }}>
            <li>
              <button type="button" className="bj-trouble-opt" disabled={!data?.canFixLink || unbind.isPending} onClick={onUnbind}>
                <span className="bj-thumb"><Icon name="user" /></span>
                <span>
                  <b>집주인이 아닌 사람이 먼저 열었어요</b>
                  <span className="bj-line-sm">열람 계정 풀기 · 같은 링크를 다시 써요</span>
                </span>
                <Icon name="right" />
              </button>
            </li>
            <li>
              <button type="button" className="bj-trouble-opt" disabled={!data?.canFixLink || reissue.isPending} onClick={() => setConfirmReissue(true)}>
                <span className="bj-thumb"><Icon name="link" /></span>
                <span>
                  <b>링크를 잘못 보냈어요</b>
                  <span className="bj-line-sm">새 링크 만들기 · 지금 링크는 못 쓰게 돼요</span>
                </span>
                <Icon name="right" />
              </button>
            </li>
          </ul>
          {!data?.canFixLink ? <p className="bj-tiny bj-mt8">집주인이 이미 응답해서 링크를 바꿀 수 없어요</p> : null}
          {confirmReissue ? (
            <div className="bj-mt12">
              <Note tone="warn" icon="alert">
                지금 링크는 다시 살릴 수 없어요. 새 링크를 만든 뒤 다시 보내 주세요
              </Note>
              <div className="bj-dialog-actions">
                <Button loading={reissue.isPending} onClick={onReissue}>
                  새 링크 만들기
                </Button>
                <Button variant="ghost" onClick={() => setConfirmReissue(false)}>
                  돌아가기
                </Button>
              </div>
            </div>
          ) : null}
          {fixError ? (
            <div className="bj-mt12">
              <Note tone="danger" icon="alert" live>
                {fixError}
              </Note>
            </div>
          ) : null}
        </Sheet>
      ) : null}
    </TenantScreen>
  )
}

