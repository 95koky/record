import { Chip, Icon, PhotoImage, Sheet, Button } from '@/components/common'
import type { DraftPhoto } from '@/features/capture/draftTypes'
import { LOOK_ITEMS, SPACE_INFO, type SpaceCode } from '@/features/capture/spaces'
import { RETENTION_NO_DATE_NOTICE, RETENTION_NOTICE, WITHDRAWAL_NOTICE } from '@/lib/retention'

export const photoSrc = (photo: Pick<DraftPhoto, 'previewUrl' | 'thumbUrl'> | undefined): string | undefined =>
  photo?.previewUrl ?? photo?.thumbUrl

/** N-02 사진 상태: 올리는 중 · 올라감 · 아직 안 올라감 · 다시 찍어 주세요 */
export function UploadBadge({ photo, onRetry }: { photo: Pick<DraftPhoto, 'upload'>; onRetry?: () => void }) {
  switch (photo.upload) {
    case 'uploading':
      return <Chip tone="navy" icon="refresh">올리는 중</Chip>
    case 'uploaded':
      return <Chip tone="ok" icon="check">계정에 보관됨</Chip>
    case 'pending':
      return (
        <span className="bj-row">
          <Chip tone="flaw" icon="alert">아직 안 올라감</Chip>
          {onRetry ? (
            <button type="button" className="tc-retry" onClick={onRetry}>
              다시 올리기
            </button>
          ) : null}
        </span>
      )
    case 'mismatch':
      return <Chip tone="red" icon="alert">다시 찍어 주세요</Chip>
  }
}

/** 공간 줄의 작은 사진 */
export function SpaceThumb({ photo, count, notApplicable }: { photo?: DraftPhoto; count: number; notApplicable?: boolean }) {
  if (notApplicable) {
    return (
      <div className="tc-thumb">
        <Icon name="x" />
      </div>
    )
  }
  if (!photo) {
    return (
      <div className="tc-thumb">
        <Icon name="camera" />
      </div>
    )
  }
  return (
    <div className="tc-thumb">
      <PhotoImage src={photoSrc(photo)} alt="" />
      {count > 0 ? <span className="tc-thumb-cnt">{count}</span> : null}
    </div>
  )
}

/** O-15 먼저 볼 곳 6가지. 지금 공간이 있으면 그 줄을 짚어 준다 */
export function LookSheet({ onClose, current }: { onClose: () => void; current?: SpaceCode }) {
  const currentName = current ? SPACE_INFO[current].short : undefined
  return (
    <Sheet title="먼저 볼 곳 6가지" onClose={onClose}>
      <p className="bj-small">퇴거 때 자주 이야기가 나오는 곳이에요. 흔한 예시라 집마다 다를 수 있어요.</p>
      <ul className="bj-lines bj-lines-flat bj-mt12">
        {LOOK_ITEMS.map((item, index) => {
          const here = current ? item.spaces.includes(current) : false
          return (
            <li key={item.title} className={`bj-line${here ? ' tc-here' : ''}`}>
              <span className="bj-thumb tc-num" aria-hidden="true">{index + 1}</span>
              <div>
                <b>{item.title}</b>
                <div className="bj-line-sm">{item.hint}</div>
              </div>
              <Chip tone={here ? 'ok' : 'plain'}>{here ? `지금 ${currentName}` : item.group}</Chip>
            </li>
          )
        })}
      </ul>
      <div className="bj-mt20">
        <Button variant="line" onClick={onClose}>닫기</Button>
      </div>
    </Sheet>
  )
}

/** O-10 개인정보 처리방침 요약(정적). 보관 기간은 퇴거 예정일부터 2년(lib/retention) */
export function PrivacySheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="개인정보 처리방침 (요약)" onClose={onClose}>
      <ul className="tc-stack" style={{ listStyle: 'none' }}>
        <li><b>받는 것</b><br />카카오 계정을 구분하는 번호, 집 주소와 입주일, 내가 찍은 사진과 글. 이름과 전화번호는 받지 않아요.</li>
        <li><b>쓰는 곳</b><br />입주 기록을 보관하고, 내가 보낸 링크를 집주인이 열었는지 알려 드리는 데만 써요.</li>
        <li><b>사진 위치 정보</b><br />사진에 든 위치 정보는 올리기 전에 지워요. 위치는 묻지 않아요.</li>
        <li><b>보관을 맡기는 곳</b><br />사진은 외부 사진 보관 업체에 맡겨 보관해요.</li>
        <li><b>보관 기간</b><br />{RETENTION_NOTICE}. {RETENTION_NO_DATE_NOTICE}.</li>
        <li><b>탈퇴·삭제</b><br />{WITHDRAWAL_NOTICE}.</li>
      </ul>
      <div className="bj-mt20">
        <Button variant="line" onClick={onClose}>닫기</Button>
      </div>
    </Sheet>
  )
}
