import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button, Dock, Loading, Note } from '@/components/common'
import PhotoSheet from '@/components/record/PhotoSheet'
import RecordView, { type OpenedPhoto } from '@/components/record/RecordView'
import { toApiFailure, useSharedRecord } from '@/hooks/useLandlord'
import { useKakaoLoginStart } from '@/hooks/useKakaoLoginStart'
import { formatDateTime } from '@/lib/dates'
import { defectLabelName, REQUIRED_SPACES, spaceName } from '@/lib/labels'
import { isWellFormedLinkToken } from '@/lib/linkToken'
import { answeredCount, respondableSpaces } from '@/lib/responses'
import BlockedNotice from './BlockedNotice'

/** L-03 기록 열람(읽기만). 로그인하지 않았으면 첫 화면으로, 다른 계정이 연 링크면 L-02 를 보여 준다 */
export default function RecordPage() {
  const { linkToken = '' } = useParams()
  const navigate = useNavigate()
  const wellFormed = isWellFormedLinkToken(linkToken)
  const record = useSharedRecord(linkToken, wellFormed)
  const loginStart = useKakaoLoginStart(linkToken)
  const [opened, setOpened] = useState<OpenedPhoto | null>(null)

  const failure = record.isError ? toApiFailure(record.error) : null
  useEffect(() => {
    if (failure?.status === 401) navigate(`/l/${linkToken}`, { replace: true })
  }, [failure, linkToken, navigate])

  if (!wellFormed) return <BlockedNotice kind="unavailable" />
  if (record.isPending) return <Loading text="기록을 여는 중이에요" />
  if (failure) {
    if (failure.code === 'LINK_BOUND_TO_OTHER_ACCOUNT') {
      return <BlockedNotice kind="other-account" onLoginAgain={loginStart.start} loggingIn={loginStart.isPending} loginError={loginStart.isError} />
    }
    if (failure.code === 'LINK_UNAVAILABLE') return <BlockedNotice kind="unavailable" />
    if (failure.status === 401) return <Loading />
    return (
      <div className="bj-pad bj-mt24">
        <Note tone="danger" icon="alert" live>
          {failure.message}
        </Note>
        <div className="bj-mt16">
          <Button variant="line" icon="refresh" onClick={() => void record.refetch()}>
            다시 시도
          </Button>
        </div>
      </div>
    )
  }
  if (!record.data) return <Loading />

  const data = record.data
  const targets = respondableSpaces(data.firstRecord)
  const done = answeredCount(targets, data.myResponses)
  const allAnswered = targets.length > 0 && done === targets.length

  return (
    <>
      <RecordView record={data} onOpenPhoto={setOpened} />
      <div style={{ height: 24 }} />
      {opened ? (
        <PhotoSheet
          title={`${spaceName(opened.space.spaceCode)} · ${opened.additionLabel ? `추가 기록 · ${opened.additionLabel}` : opened.photo.shotType === 'WIDE' ? '전체' : '가까이'}`}
          imageUrl={opened.photo.original?.url ?? opened.photo.thumbnail.url}
          labelName={opened.photo.label ? defectLabelName(opened.photo.label) : null}
          text={opened.photo.text}
          savedAtText={formatDateTime(opened.photo.receivedAt)}
          onClose={() => setOpened(null)}
        />
      ) : null}
      {data.respondEnabled ? (
        <Dock hint={done > 0 ? `필수 ${REQUIRED_SPACES.length}곳 중 ${done}곳 응답함` : '사진을 다 보셨나요?'}>
          <Button onClick={() => navigate(`/l/${linkToken}/${allAnswered ? 'done' : 'respond'}`)}>
            {allAnswered ? '남긴 응답 보기' : '확인 남기러 가기'}
          </Button>
        </Dock>
      ) : null}
    </>
  )
}
