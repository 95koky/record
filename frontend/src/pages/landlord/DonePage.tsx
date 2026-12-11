import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useState } from 'react'
import { Button, Dock, Icon, Loading, Note, PhotoImage, Sheet } from '@/components/common'
import { useSharedRecord, toApiFailure } from '@/hooks/useLandlord'
import { responseErrorText, useResponseSender } from '@/hooks/useResponseSender'
import { formatTime } from '@/lib/dates'
import { REQUIRED_SPACES, spaceName } from '@/lib/labels'
import { isWellFormedLinkToken } from '@/lib/linkToken'
import { currentResponse, previousResponses } from '@/lib/responses'
import { useUiStore } from '@/store'
import type { DeliverySchemas } from '@/types/api'
import BlockedNotice from './BlockedNotice'
import OpinionSheet from './OpinionSheet'

type Line = DeliverySchemas['LandlordResponseLine']
type SpaceCode = DeliverySchemas['SpaceCode']

const kindText = (line: Line) => (line.kind === 'ACKNOWLEDGED' ? '받아 보았어요 (내용 동의 아님)' : '다른 의견 남김')

/** L-05 응답 완료와 다시 보기. 남긴 응답은 지울 수 없고, 바꾸면 새 줄로 쌓인다 */
export default function DonePage() {
  const { linkToken = '' } = useParams()
  const navigate = useNavigate()
  const wellFormed = isWellFormedLinkToken(linkToken)
  const record = useSharedRecord(linkToken, wellFormed)
  const sender = useResponseSender(linkToken)
  const showToast = useUiStore((state) => state.showToast)
  const [changing, setChanging] = useState<{ space: SpaceCode; mode: 'choose' | 'opinion' } | null>(null)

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
  const lines = data.myResponses
  const rows = REQUIRED_SPACES.map((code) => data.firstRecord.find((space) => space.spaceCode === code)).filter(
    (space): space is NonNullable<typeof space> => space !== undefined,
  )
  const hasAny = rows.some((space) => currentResponse(lines, space.spaceCode))
  const errorText = responseErrorText(sender.error)
  const closeChange = () => {
    sender.clearError()
    setChanging(null)
  }
  const itemTarget = (space: SpaceCode): DeliverySchemas['ResponseTarget'] => ({ scope: 'ITEM', section: 'FIRST', spaceCode: space })

  return (
    <>
      <div className="bj-sealhead">
        <div className="bj-sealicon bj-sealicon-ok">
          <Icon name="check" />
        </div>
        <h1 className="bj-h2">{hasAny ? '응답을 남겼어요' : '아직 남긴 응답이 없어요'}</h1>
        <p className="bj-small bj-mt4">{hasAny ? '보낸 분의 앱에서 확인할 수 있어요' : '기록을 보고 공간마다 응답을 남길 수 있어요'}</p>
      </div>
      <div className="bj-pad bj-mt16">
        {hasAny ? (
          <ul className="bj-lines bj-lines-flat">
            {rows.map((space) => {
              const name = spaceName(space.spaceCode)
              if (space.status === 'NOT_APPLICABLE') {
                return (
                  <li className="bj-line" key={space.spaceCode}>
                    <span className="bj-thumb"><Icon name="x" /></span>
                    <div>
                      <b>{name}</b>
                      <div className="bj-line-sm">{space.spaceCode === 'KITCHEN' ? '주방 없음' : '해당 없음'}</div>
                    </div>
                    <span />
                  </li>
                )
              }
              const current = currentResponse(lines, space.spaceCode)
              const older = previousResponses(lines, space.spaceCode)
              return (
                <li className="bj-line" key={space.spaceCode}>
                  <span className="bj-thumb">
                    <PhotoImage src={space.photos[0]?.thumbnail.url} alt={`${name} 사진`} />
                  </span>
                  <div>
                    <b>{name}</b>
                    <div className="bj-line-sm">
                      {current ? `${kindText(current)} · ${formatTime(current.respondedAt)}` : '응답 없음'}
                    </div>
                    {current?.kind === 'OBJECTION' && current.text ? <p className="bj-quote">“{current.text}”</p> : null}
                    {current?.photos?.length ? (
                      <div className="bj-attach bj-mt8">
                        {current.photos.map((photo, index) => (
                          <span className="bj-thumb bj-thumb-md" key={photo.url}>
                            <PhotoImage src={photo.url} alt={`${name} 의견에 붙인 사진 ${index + 1}`} />
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {older.map((line) => (
                      <div className="bj-line-sm bj-line-old" key={line.responseId}>
                        이전: {kindText(line)} · {formatTime(line.respondedAt)}
                      </div>
                    ))}
                  </div>
                  <Button small variant="line" disabled={!data.respondEnabled} onClick={() => setChanging({ space: space.spaceCode, mode: 'choose' })} aria-label={`${name} 응답 바꾸기`}>
                    바꾸기
                  </Button>
                </li>
              )
            })}
          </ul>
        ) : null}
        <div className="bj-mt12">
          <Note tone="plain">남긴 응답은 지울 수 없어요. 바꾸면 새 줄로 쌓이고, 보낸 분에게도 이전 응답이 함께 보여요</Note>
        </div>
      </div>
      <div style={{ height: 24 }} />
      <Dock>
        {hasAny ? (
          <Button variant="line" onClick={() => navigate(`/l/${linkToken}/record`)}>
            기록 다시 보기
          </Button>
        ) : (
          <Button onClick={() => navigate(`/l/${linkToken}/respond`)}>확인 남기러 가기</Button>
        )}
      </Dock>

      {changing?.mode === 'choose' ? (
        <Sheet title={`${spaceName(changing.space)} · 응답 바꾸기`} onClose={closeChange}>
          <p className="bj-small bj-mt4">지금 응답은 지워지지 않고 &quot;이전&quot;으로 남아요</p>
          {errorText ? (
            <div className="bj-mt12">
              <Note tone="danger" icon="alert" live>
                {errorText}
              </Note>
            </div>
          ) : null}
          <div className="bj-opt-list">
            <Button
              variant="line"
              loading={sender.isPending}
              onClick={async () => {
                if (await sender.send({ target: itemTarget(changing.space), kind: 'ACKNOWLEDGED' })) {
                  setChanging(null)
                  showToast('응답을 바꿨어요')
                }
              }}
            >
              받아 보았어요
            </Button>
            <Button variant="line" onClick={() => setChanging({ space: changing.space, mode: 'opinion' })}>
              다른 의견 남기기
            </Button>
            <Button variant="ghost" onClick={closeChange}>
              그대로 두기
            </Button>
          </div>
        </Sheet>
      ) : null}
      {changing?.mode === 'opinion' ? (
        <OpinionSheet
          linkToken={linkToken}
          spaceTitle={spaceName(changing.space)}
          sending={sender.isPending}
          errorText={errorText}
          onClose={closeChange}
          onSubmit={async ({ text, photoKeys }) => {
            const ok = await sender.send({
              target: itemTarget(changing.space),
              kind: 'OBJECTION',
              text,
              ...(photoKeys.length > 0 ? { photoKeys } : {}),
            })
            if (ok) {
              setChanging(null)
              showToast('응답을 바꿨어요')
            }
          }}
        />
      ) : null}
    </>
  )
}
