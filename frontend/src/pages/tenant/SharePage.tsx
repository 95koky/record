import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AppBar, Button, Dialog, Dock, Icon, Loading, Note } from '@/components/common'
import TenantScreen from '@/layouts/TenantScreen'
import { toApiFailure } from '@/services/api/errors'
import { newIdempotencyKey } from '@/services/api/idempotency'
import { useCurrentRecord, useRecordDelivery, useShareDraft } from '@/hooks/useTenantLate'
import { failureText } from '@/lib/errorText'
import { shareText, type ShareChannel } from '@/lib/share'
import { useUiStore } from '@/store'

/** T-10 집주인에게 보내기. 링크와 메시지 초안을 보여 주고 휴대폰 공유창으로 보낸 뒤 "보냈어요"를 남긴다 */
export default function SharePage() {
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const round = search.get('round') === 'second' ? 'SECOND' : 'FIRST'
  const showToast = useUiStore((state) => state.showToast)
  const { record, isPending: recordPending } = useCurrentRecord()
  const draft = useShareDraft(record?.recordId, round)
  const delivery = useRecordDelivery(record?.recordId)
  const [asking, setAsking] = useState<ShareChannel | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const deliveryKey = useRef<string | null>(null)

  const failure = draft.isError ? toApiFailure(draft.error) : null

  if (recordPending || (draft.isPending && record)) return <Loading text="보낼 글을 준비하는 중이에요" />

  const fullText = draft.data ? `${draft.data.messageDraft.text.trimEnd()}\n${draft.data.linkUrl}` : ''

  const send = async () => {
    if (!draft.data) return
    setMessage(null)
    try {
      const outcome = await shareText(fullText, '집주인에게 보내기')
      if (outcome.copied) showToast('글을 복사했어요. 카카오톡이나 문자에 붙여 넣어 보내 주세요')
      setAsking(outcome.channel)
    } catch {
      setMessage('공유창을 열지 못했어요. 잠시 뒤에 다시 눌러 주세요')
    }
  }

  const markSent = (channel: ShareChannel) => {
    deliveryKey.current = deliveryKey.current ?? newIdempotencyKey()
    delivery.mutate(
      { body: { channel, round }, idempotencyKey: deliveryKey.current },
      {
        onSuccess: () => {
          deliveryKey.current = null
          setAsking(null)
          showToast('보냈다고 남겼어요')
          navigate('/status')
        },
      },
    )
  }

  const deliveryFailure = delivery.isError ? failureText(toApiFailure(delivery.error)) : null

  return (
    <TenantScreen>
      <AppBar title="집주인에게 알리기" onBack={() => navigate(-1)} />
      <div>
        <div className="bj-pad">
          <h2 className="bj-h3 bj-mt8">이 메시지를 보내요</h2>
          <p className="bj-small bj-mt4">고정 문구에 집 주소·동·호수와 내가 남긴 흠만 채웠어요.</p>
          {failure ? (
            <div className="bj-mt12">
              <Note tone="danger" icon="alert" live>
                {failureText(failure)}
              </Note>
              <div className="bj-mt12">
                <Button variant="line" icon="refresh" onClick={() => void draft.refetch()}>
                  다시 시도
                </Button>
              </div>
            </div>
          ) : null}
          {!record && !failure ? (
            <div className="bj-mt12">
              <Note tone="warn" icon="alert" live>
                아직 집주인에게 보낼 입주 기록이 없어요. 입주 기록을 확정하면 여기서 보낼 수 있어요.
              </Note>
              <div className="bj-mt12">
                <Button variant="line" onClick={() => navigate('/record')}>입주 기록으로 가기</Button>
              </div>
            </div>
          ) : null}
          {draft.data ? (
            <>
              <div className="bj-msgbox bj-mt12">
                <div className="bj-msghd">
                  <Icon name="msg" />
                  이 글이 그대로 가요
                </div>
                <p className="bj-bubble" data-testid="message-text">
                  {draft.data.messageDraft.text.trimEnd()}
                  {'\n'}
                  <span className="bj-bubble-link">{draft.data.linkUrl}</span>
                </p>
              </div>
              <p className="bj-tiny bj-mt8">집 주소와 동·호수는 들어가요</p>
              {draft.data.messageDraft.omittedDefectCount > 0 ? (
                <p className="bj-tiny bj-mt4">흠은 최대 10건까지 적고 나머지 {draft.data.messageDraft.omittedDefectCount}건은 &quot;외 n건&quot;으로 줄였어요</p>
              ) : null}
            </>
          ) : null}
          {message ? (
            <div className="bj-mt12">
              <Note tone="danger" icon="alert" live>
                {message}
              </Note>
            </div>
          ) : null}
          <div style={{ height: 16 }} />
        </div>
      </div>
      {record ? (
        <Dock>
          <Button icon="share" disabled={!draft.data} onClick={() => void send()}>
            공유하기로 보내기
          </Button>
          <Button variant="ghost" onClick={() => navigate('/status')}>
            나중에 보내기
          </Button>
        </Dock>
      ) : null}
      {asking ? (
        <Dialog
          title="집주인에게 보내셨나요?"
          onClose={() => setAsking(null)}
          actions={
            <>
              <Button loading={delivery.isPending} onClick={() => markSent(asking)}>
                보냈어요
              </Button>
              <Button variant="ghost" onClick={() => setAsking(null)}>
                아직 안 보냈어요
              </Button>
            </>
          }
        >
          보냈다고 남기면 집주인 상태를 보여 드려요. 이 표시는 내가 직접 남기는 기록이에요.
          {deliveryFailure ? (
            <div className="bj-mt12">
              <Note tone="danger" icon="alert" live>
                {deliveryFailure}
              </Note>
            </div>
          ) : null}
        </Dialog>
      ) : null}
    </TenantScreen>
  )
}
