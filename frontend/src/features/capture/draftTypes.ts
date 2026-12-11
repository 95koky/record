import type { RecordSchemas } from '@/types/api'
import type { DefectLabel, SpaceCode } from './spaces'

type S = RecordSchemas

/** N-02 사진 상태: 올리는 중 · 올라감 · 아직 안 올라감 · 지문 불일치("다시 찍어 주세요") */
export type UploadState = 'uploading' | 'uploaded' | 'pending' | 'mismatch'

export interface DraftPhoto {
  photoNo: string
  spaceCode: SpaceCode
  shotType: S['ShotType']
  upload: UploadState
  /** 방금 찍은 사진의 화면용 주소. 서버에서 불러온 사진은 thumbUrl 을 쓴다 */
  previewUrl?: string
  thumbUrl?: string
  /** 아직 서버에 없는 사진의 파일. 다시 올릴 때 같은 파일을 쓴다 */
  file?: Blob
  clientHash?: string
  capturedAt?: string
  label?: DefectLabel | null
  text?: string
  /** label·text 가 서버에 저장됐는지 */
  detailSaved: boolean
  /** 지문값 불일치로 이미 한 번 다시 올렸는지 */
  mismatchRetried: boolean
  receivedAt?: string
}

export interface DraftSpace {
  /** 사용자가 이 공간에서 고른 상태. 아직 고르지 않았으면 null */
  status: S['SpaceStatus'] | null
  photos: DraftPhoto[]
}

export type DraftSpaces = Partial<Record<SpaceCode, DraftSpace>>

export interface HouseDraft {
  address: string
  addressDetail: string
  moveInDate: string
  moveOutDate: string | null
}
