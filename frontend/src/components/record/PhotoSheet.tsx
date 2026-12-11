import { Chip, PhotoImage, Sheet, Button, Icon } from '@/components/common'

interface PhotoSheetProps {
  title: string
  /** 큰 사진을 볼 읽기 주소. 아직 받는 중이면 비워 둔다 */
  imageUrl?: string | null
  loading?: boolean
  failed?: boolean
  labelName?: string | null
  text?: string | null
  /** "12월 9일 오후 3:42" 처럼 이미 다듬은 보관 시각 */
  savedAtText: string
  reasonText?: string | null
  onClose: () => void
}

/** O-07: 사진 크게 보기(이름표·메모·보관 시각). 임대인 웹과 임차인 모아 보기가 함께 쓴다 */
export default function PhotoSheet({ title, imageUrl, loading, failed, labelName, text, savedAtText, reasonText, onClose }: PhotoSheetProps) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="bj-photo bj-mt12" style={{ aspectRatio: '4 / 3' }}>
        {loading ? (
          <div className="bj-photo-missing" role="status">
            <span className="bj-spin" aria-hidden="true" />
            <span>큰 사진을 불러오는 중이에요</span>
          </div>
        ) : failed ? (
          <PhotoImage src={null} alt={title} showText />
        ) : (
          <PhotoImage src={imageUrl} alt={title} showText />
        )}
        <span className="bj-photo-time">
          <Icon name="lock" />
          {savedAtText} 보관
        </span>
      </div>
      {labelName || text ? (
        <div className="bj-flawnote">
          {labelName ? (
            <Chip tone="flaw" icon="flaw">
              {labelName}
            </Chip>
          ) : null}
          {text ? <span className="bj-small">{text}</span> : null}
        </div>
      ) : null}
      {reasonText ? <p className="bj-tiny bj-mt8">늦게 남긴 까닭: {reasonText}</p> : null}
      <p className="bj-tiny bj-mt12">잠긴 기록이라 고치거나 지울 수 없어요</p>
      <div className="bj-mt16">
        <Button variant="line" onClick={onClose}>
          닫기
        </Button>
      </div>
    </Sheet>
  )
}
