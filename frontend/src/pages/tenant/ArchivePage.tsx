import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { AppBar, Button, Chip, Icon, Loading, Note, PhotoFailureNotice, PhotoFailureScope, PhotoImage } from '@/components/common'
import PhotoSheet from '@/components/record/PhotoSheet'
import TenantScreen from '@/layouts/TenantScreen'
import { toApiFailure } from '@/services/api/errors'
import { useCurrentRecord, useOriginalUrl } from '@/hooks/useTenantLate'
import { failureText } from '@/lib/errorText'
import { formatDateTime, formatDateValue, moveInDayNumber } from '@/lib/dates'
import { defectLabelName, sortSpaces, spaceName } from '@/lib/labels'
import type { RecordSchemas } from '@/types/api'

type Photo = RecordSchemas['TenantPhotoView']
type SpaceProgress = RecordSchemas['SpaceProgress']

interface Opened {
  photo: Photo
  space: SpaceProgress
}

const shotName = (photo: Photo) => (photo.shotType === 'WIDE' ? '전체' : photo.label ? defectLabelName(photo.label) : '가까이')

function OriginalPhotoSheet({ opened, moveInDate, onClose }: { opened: Opened; moveInDate: string; onClose: () => void }) {
  const original = useOriginalUrl(opened.photo.photoNo)
  const { photo, space } = opened
  const addition = photo.phase === 'ADDITION'
  const title = `${spaceName(space.spaceCode)} · ${addition ? `추가 기록 · 입주 ${moveInDayNumber(moveInDate, photo.receivedAt)}일째` : photo.shotType === 'WIDE' ? '전체' : '가까이'}`
  return (
    <PhotoSheet
      title={title}
      imageUrl={original.data?.url ?? photo.thumbnail.url}
      loading={original.isPending}
      failed={original.isError}
      labelName={photo.label ? defectLabelName(photo.label) : null}
      text={photo.text}
      savedAtText={formatDateTime(photo.receivedAt)}
      reasonText={photo.lateUpload && addition ? '살아 보니 알게 됨·입주 날엔 못 봄 중 고른 까닭이 있으면 함께 남아요' : null}
      onClose={onClose}
    />
  )
}

function PhotoGrid({ space, photos, onOpen, addition, moveInDate }: { space: SpaceProgress; photos: Photo[]; onOpen: (opened: Opened) => void; addition?: boolean; moveInDate: string }) {
  return (
    <div className="bj-pgrid">
      {photos.map((photo) => (
        <button
          type="button"
          key={photo.photoNo}
          className="bj-photo bj-photo-open"
          aria-label={`${spaceName(space.spaceCode)} ${shotName(photo)} 사진 크게 보기`}
          onClick={() => onOpen({ photo, space })}
        >
          <PhotoImage src={photo.thumbnail.url} alt={`${spaceName(space.spaceCode)} ${shotName(photo)}`} />
          <span className={`bj-photo-badge${addition ? ' bj-photo-badge-add' : ''}`}>
            {addition ? `입주 ${moveInDayNumber(moveInDate, photo.receivedAt)}일째` : shotName(photo)}
          </span>
        </button>
      ))}
    </div>
  )
}

/** T-12 기록 모아 보기. 확정한 기록을 공간별 사진첩으로 다시 보고, 사진을 누르면 크게 본다 */
export default function ArchivePage() {
  const navigate = useNavigate()
  const { record, isPending, isError, error } = useCurrentRecord()
  const [opened, setOpened] = useState<Opened | null>(null)
  const location = useLocation()
  const fresh = (location.state as { freshPhotoNos?: string[] } | null)?.freshPhotoNos ?? []

  if (isPending) return <Loading />
  if (isError || !record) {
    return (
      <TenantScreen tabs sub>
        <AppBar title="기록 모아 보기" onBack={() => navigate('/status')} backLabel="상태 화면으로 돌아가기" />
        <div className="bj-pad">
          {/* 기록이 아직 없는 것은 오류가 아니라 평소 상태라 경고 모양을 쓰지 않는다 */}
          <Note tone={isError ? 'danger' : 'info'} icon={isError ? 'alert' : 'info'} live={isError}>
            {isError ? failureText(toApiFailure(error)) : '아직 모아 볼 기록이 없어요'}
          </Note>
          {!isError ? (
            <div className="bj-mt16">
              <Button onClick={() => navigate('/record')}>입주 기록으로 가기</Button>
            </div>
          ) : null}
        </div>
      </TenantScreen>
    )
  }

  const spaces = sortSpaces(record.spaces)
  const moveInPhotos = (space: SpaceProgress) => space.photos.filter((photo) => photo.phase === 'MOVE_IN')
  const additions = spaces.flatMap((space) => space.photos.filter((photo) => photo.phase === 'ADDITION').map((photo) => ({ space, photo })))
  const photoTotal = spaces.reduce((sum, space) => sum + space.photos.filter((photo) => photo.phase !== 'MOVE_OUT').length, 0)
  const compareTarget = spaces.find((space) => space.photos.some((photo) => photo.phase === 'MOVE_OUT'))?.spaceCode

  return (
    <TenantScreen tabs sub>
      <PhotoFailureScope>
      <AppBar title="" onBack={() => navigate('/status')} backLabel="상태 화면으로 돌아가기" />
      <div className="bj-head" style={{ paddingBottom: 14 }}>
        <p className="bj-eyebrow">기록 모아 보기</p>
        <h1 className="bj-head-addr">{record.address}</h1>
        <div className="bj-meta">
          {record.moveInConfirmedAt ? (
            <Chip tone="navy" icon="lock">
              입주 {formatDateValue(record.moveInDate)} 확정
            </Chip>
          ) : null}
          <Chip icon="camera">사진 {photoTotal}장</Chip>
        </div>
      </div>
      <PhotoFailureNotice />
      {additions.length > 0 ? (
        <section className="bj-sect" aria-label="추가 기록">
          <h2 className="bj-sect-title">
            추가 기록<span className="bj-tiny">확정 뒤 덧붙임</span>
          </h2>
          <div className="bj-pgrid">
            {additions.map(({ space, photo }) => (
              <button
                type="button"
                key={photo.photoNo}
                className="bj-photo bj-photo-open"
                aria-label={`${spaceName(space.spaceCode)} 추가 기록 사진 크게 보기`}
                onClick={() => setOpened({ photo, space })}
              >
                <PhotoImage src={photo.thumbnail.url} alt={`${spaceName(space.spaceCode)} 추가 기록`} />
                <span className="bj-photo-badge bj-photo-badge-add">
                  {fresh.includes(photo.photoNo) ? '방금 남김 · ' : ''}입주 {moveInDayNumber(record.moveInDate, photo.receivedAt)}일째
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}
      {record.moveOutConfirmedAt && compareTarget ? (
        <div className="bj-pad bj-mt12">
          <button type="button" className="bj-card bj-card-pad" style={{ display: 'block', width: '100%', textAlign: 'left' }} onClick={() => navigate(`/compare/${compareTarget}`)}>
            <div className="bj-locked">
              <span className="bj-locked-ic">
                <Icon name="refresh" />
              </span>
              <div style={{ flex: 1 }}>
                <b style={{ fontSize: 15 }}>퇴거 기록 · {formatDateTime(record.moveOutConfirmedAt)} 확정</b>
                <div className="bj-tiny">입주·퇴거 나란히 비교 보기</div>
              </div>
              <Icon name="right" />
            </div>
          </button>
        </div>
      ) : null}
      {spaces
        .filter((space) => moveInPhotos(space).length > 0)
        .map((space) => (
          <section className="bj-sect" key={space.spaceCode} aria-label={spaceName(space.spaceCode)}>
            <h2 className="bj-sect-title">
              {spaceName(space.spaceCode)}
              <span className="bj-tiny">{moveInPhotos(space).length}장</span>
            </h2>
            <PhotoGrid space={space} photos={moveInPhotos(space)} onOpen={setOpened} moveInDate={record.moveInDate} />
          </section>
        ))}
      <div style={{ height: 20 }} />
      {opened ? <OriginalPhotoSheet opened={opened} moveInDate={record.moveInDate} onClose={() => setOpened(null)} /> : null}
      </PhotoFailureScope>
    </TenantScreen>
  )
}
