import type { DeliverySchemas } from '@/types/api'
import { Chip, Icon, Note, PhotoFailureNotice, PhotoFailureScope, PhotoImage } from '@/components/common'
import { flawCountOf, flawPhotos } from '@/lib/defects'
import { defectLabelName, REQUIRED_SPACES, spaceName } from '@/lib/labels'
import { formatDateValue, formatDateTime, formatTime } from '@/lib/dates'
import './record.css'

type LandlordRecord = DeliverySchemas['LandlordRecordView']
type SpaceView = DeliverySchemas['LandlordSpaceView']
type PhotoView = DeliverySchemas['LandlordPhotoView']

export interface OpenedPhoto {
  photo: PhotoView
  space: SpaceView
  /** 추가 기록이면 그 이름표("입주 3일째 추가") */
  additionLabel?: string
}

interface RecordViewProps {
  record: LandlordRecord
  onOpenPhoto: (opened: OpenedPhoto) => void
}

const shotName = (photo: PhotoView) => (photo.shotType === 'WIDE' ? '전체' : '가까이')

function orderSpaces(spaces: SpaceView[]): SpaceView[] {
  const rank = (code: SpaceView['spaceCode']) => {
    const index = REQUIRED_SPACES.indexOf(code)
    return index === -1 ? REQUIRED_SPACES.length : index
  }
  return [...spaces].sort((a, b) => rank(a.spaceCode) - rank(b.spaceCode))
}

function PhotoGrid({ space, additionLabel, onOpenPhoto }: { space: SpaceView; additionLabel?: string; onOpenPhoto: RecordViewProps['onOpenPhoto'] }) {
  return (
    <div className="bj-pgrid">
      {space.photos.map((photo) => (
        <button
          type="button"
          key={photo.photoNo}
          className={`bj-photo bj-photo-open${space.photos.length === 1 ? ' bj-photo-wide' : ''}`}
          aria-label={`${spaceName(space.spaceCode)} ${shotName(photo)} 사진 크게 보기`}
          onClick={() => onOpenPhoto({ photo, space, additionLabel })}
        >
          <PhotoImage src={photo.thumbnail.url} alt={`${spaceName(space.spaceCode)} ${shotName(photo)}`} />
          <span className={`bj-photo-badge${additionLabel ? ' bj-photo-badge-add' : ''}`}>{additionLabel ? '추가' : shotName(photo)}</span>
          <span className="bj-photo-time">{formatTime(photo.receivedAt)}</span>
        </button>
      ))}
    </div>
  )
}

function FlawNotes({ space, addition = false }: { space: SpaceView; addition?: boolean }) {
  // 입주 날 확정분은 흠 건수와 같은 기준(흠 있음 공간의 가까이 사진). 추가 기록은 따로 세지 않으므로 가까이 사진 그대로
  const photos = addition ? space.photos.filter((photo) => photo.shotType === 'CLOSE') : flawPhotos(space)
  return (
    <>
      {photos.map((photo) => (
        <div className="bj-flawnote" key={photo.photoNo}>
          <Chip tone="flaw" icon="flaw">
            {defectLabelName(photo.label)}
          </Chip>
          {photo.text ? <span className="bj-small">{photo.text}</span> : null}
        </div>
      ))}
    </>
  )
}

function SpaceSection({ space, additions, onOpenPhoto }: { space: SpaceView; additions: { label: string; space: SpaceView }[]; onOpenPhoto: RecordViewProps['onOpenPhoto'] }) {
  const name = spaceName(space.spaceCode)
  if (space.status === 'NOT_APPLICABLE') {
    return (
      <section className="bj-rsect" aria-label={name}>
        <div className="bj-rsect-hd">
          <b>{name}</b>
          <Chip>{space.spaceCode === 'KITCHEN' ? '주방 없음' : '해당 없음'}</Chip>
        </div>
      </section>
    )
  }
  const flawCount = flawCountOf(space)
  return (
    <section className="bj-rsect" aria-label={name}>
      <div className="bj-rsect-hd">
        <b>{name}</b>
        {flawCount > 0 ? (
          <Chip tone="flaw">흠 {flawCount}건</Chip>
        ) : (
          <Chip tone="ok" icon="check">
            흠 없음
          </Chip>
        )}
      </div>
      <PhotoGrid space={space} onOpenPhoto={onOpenPhoto} />
      <FlawNotes space={space} />
      {additions.map(({ label, space: added }) => (
        <div className="bj-addblock" key={label + added.spaceCode}>
          <div className="bj-addblock-hd">
            <Chip tone="add" icon="plus">
              추가 기록 · {label}
            </Chip>
            <span className="bj-tiny">입주 날 확정분과 따로</span>
          </div>
          <PhotoGrid space={added} additionLabel={label} onOpenPhoto={onOpenPhoto} />
          <FlawNotes space={added} addition />
        </div>
      ))}
    </section>
  )
}

/**
 * 기록 읽기 화면의 본문. 임대인 웹(L-03)과 임차인 앱의 "집주인 화면으로 보기"(T-11)가 같이 쓴다.
 * 앱이 웹 부품을 가져다 쓰는 방향만 허용되므로 이 폴더는 @capacitor 를 가져오지 않는다.
 */
export default function RecordView({ record, onOpenPhoto }: RecordViewProps) {
  const spaces = orderSpaces(record.firstRecord)
  const additionCount = record.additions.length
  const additionsOf = (code: SpaceView['spaceCode']) =>
    record.additions.flatMap((addition) =>
      addition.spaces.filter((space) => space.spaceCode === code).map((space) => ({ label: addition.dayLabel, space })),
    )
  const knownCodes = new Set(spaces.map((space) => space.spaceCode))
  const orphanAdditions = record.additions.flatMap((addition) =>
    addition.spaces.filter((space) => !knownCodes.has(space.spaceCode)).map((space) => ({ label: addition.dayLabel, space })),
  )

  return (
    <PhotoFailureScope>
      <div className="bj-rechead">
        <p className="bj-eyebrow">새로 입주한 분의 입주 기록</p>
        <h2 className="bj-h2 bj-mt4">{record.address}</h2>
        <div className="bj-meta">
          <Chip icon="cal">입주 {formatDateValue(record.moveInDate)}</Chip>
          <Chip tone="navy" icon="lock">
            {formatDateTime(record.moveInConfirmedAt)} 확정
          </Chip>
          {additionCount > 0 ? (
            <Chip tone="add" icon="plus">
              추가 기록 {additionCount}건
            </Chip>
          ) : null}
        </div>
        {record.mode === 'LANDLORD' && record.respondEnabled ? (
          <div className="bj-mt12">
            <Note>다 보신 뒤 맨 아래에서 공간마다 &quot;받아 보았어요&quot; 또는 &quot;다른 의견&quot;을 남길 수 있어요</Note>
          </div>
        ) : null}
      </div>
      <PhotoFailureNotice />
      {spaces.map((space) => (
        <SpaceSection key={space.spaceCode} space={space} additions={additionsOf(space.spaceCode)} onOpenPhoto={onOpenPhoto} />
      ))}
      {orphanAdditions.length > 0 ? (
        <section className="bj-rsect" aria-label="추가 기록">
          {orphanAdditions.map(({ label, space }) => (
            <div className="bj-addblock" key={label + space.spaceCode}>
              <div className="bj-addblock-hd">
                <Chip tone="add" icon="plus">
                  {spaceName(space.spaceCode)} · 추가 기록 · {label}
                </Chip>
              </div>
              <PhotoGrid space={space} additionLabel={label} onOpenPhoto={onOpenPhoto} />
              <FlawNotes space={space} />
            </div>
          ))}
        </section>
      ) : null}
    </PhotoFailureScope>
  )
}

export function PreviewBar({ onClose }: { onClose: () => void }) {
  return (
    <div className="bj-previewbar" role="note">
      <Icon name="eye" />
      내 기록이에요. 집주인에게는 이렇게 보여요
      <button type="button" onClick={onClose}>
        닫기
      </button>
    </div>
  )
}
