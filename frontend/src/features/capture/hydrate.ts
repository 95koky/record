import type { RecordSchemas } from '@/types/api'
import type { DraftPhoto, DraftSpaces } from './draftTypes'
import { ALL_SPACES } from './spaces'

/** 서버 진행판(이어 하기)을 이 기기의 초안 모양으로 바꾼다. 서버에 있는 사진은 이미 올라간 사진이다 */
export function boardToDraftSpaces(board: RecordSchemas['ProgressBoardResponse']): DraftSpaces {
  const spaces: DraftSpaces = {}
  for (const progress of board.spaces) {
    if (!ALL_SPACES.includes(progress.spaceCode)) continue
    const photos: DraftPhoto[] = progress.photos
      .filter((photo) => photo.phase === 'MOVE_IN')
      .map((photo) => ({
        photoNo: photo.photoNo,
        spaceCode: progress.spaceCode,
        shotType: photo.shotType,
        upload: photo.hashMatch === 'MATCH' ? 'uploaded' : 'mismatch',
        thumbUrl: photo.thumbnail.url,
        capturedAt: photo.capturedAt ?? undefined,
        receivedAt: photo.receivedAt,
        label: photo.label ?? null,
        text: photo.text ?? undefined,
        detailSaved: true,
        mismatchRetried: true,
      }))
    spaces[progress.spaceCode] = { status: progress.status ?? null, photos }
  }
  return spaces
}
