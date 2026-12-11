import { captureService } from '@/services/api/captureService'
import { toApiFailure } from '@/services/api/errors'
import { failureMessage } from '@/features/capture/messages'
import type { DraftPhoto } from '@/features/capture/draftTypes'
import type { ProcessedPhoto } from '@/features/photo'
import { PHOTO_LIMITS } from '@/features/photo'
import { useDraftStore } from '@/store/draftStore'
import { useUiStore } from '@/store'
import type { RecordSchemas } from '@/types/api'
import { spaceOf } from '@/features/capture/selectors'
import type { SpaceCode } from '@/features/capture/spaces'

type S = RecordSchemas

/**
 * 올릴 때 싣는 공간 상태. 가까이 사진은 흠 있음, 전체 사진은 사용자가 이미 고른 상태가 있으면 그 값.
 * 전체 사진을 찍는 시점에는 아직 "흠 있나요?"를 고르기 전이라 흠 없음으로 먼저 싣고, 고른 뒤 setSpaceStatus 로 바로잡는다.
 */
export function statusForUpload(current: S['SpaceStatus'] | null, shotType: S['ShotType']): S['SpaceStatus'] {
  if (shotType === 'CLOSE') return 'DEFECT'
  return current ?? 'NO_DEFECT'
}

export function newPhotoNo(): string {
  return crypto.randomUUID()
}

async function pushDetail(photo: DraftPhoto): Promise<void> {
  if (photo.detailSaved || (photo.label == null && !photo.text)) return
  try {
    // 이름표가 없으면 label 칸을 아예 빼서 보낸다. 실제 서버(DefectDetailRequest.label 기본값 None)는 칸 없음을 이름표 지움으로
    // 저장하고(덮어쓰기), 모형 서버가 null 을 거절하는 것도 피한다. text 도 덮어쓰므로 항상 함께 보낸다
    const body: { label?: NonNullable<DraftPhoto['label']>; text: string } = { text: photo.text ?? '' }
    if (photo.label) body.label = photo.label
    await captureService.saveDefectDetail(photo.photoNo, body)
    useDraftStore.getState().patchPhoto(photo.photoNo, { detailSaved: true })
  } catch {
    // 상세 글 저장 실패는 사진 올리기를 막지 않는다. 사용자가 상세 화면에서 다시 저장할 수 있다
  }
}

/** 사진 1장을 올리고 결과를 초안에 반영한다. 같은 사진 번호·같은 파일이라 다시 불러도 안전하다 */
export async function uploadDraftPhoto(photoNo: string): Promise<void> {
  const store = useDraftStore.getState()
  const recordId = store.recordId
  const find = () => {
    for (const space of Object.values(useDraftStore.getState().spaces)) {
      const found = space?.photos.find((p) => p.photoNo === photoNo)
      if (found) return found
    }
    return undefined
  }
  const photo = find()
  if (!recordId || !photo?.file || !photo.clientHash) return

  const spaceStatus = statusForUpload(spaceOf(store.spaces, photo.spaceCode).status, photo.shotType)
  store.patchPhoto(photoNo, { upload: 'uploading' })

  const send = () =>
    captureService.uploadPhoto({
      recordId,
      photoNo,
      spaceCode: photo.spaceCode,
      spaceStatus,
      shotType: photo.shotType,
      phase: 'MOVE_IN',
      clientHash: photo.clientHash!,
      capturedAt: photo.capturedAt,
      file: photo.file!,
    })

  try {
    let result = await send()
    // 지문값이 서로 다르면 같은 사진을 1회 자동으로 다시 올린다(업로드 설계)
    if (result.hashMatch === 'MISMATCH' && !photo.mismatchRetried) {
      useDraftStore.getState().patchPhoto(photoNo, { mismatchRetried: true })
      result = await send()
    }
    if (result.hashMatch === 'MATCH') {
      useDraftStore.getState().patchPhoto(photoNo, {
        upload: 'uploaded',
        receivedAt: result.receivedAt,
        file: undefined,
      })
      const latest = find()
      if (latest) await pushDetail(latest)
    } else {
      useDraftStore.getState().patchPhoto(photoNo, { upload: 'mismatch', receivedAt: result.receivedAt })
    }
  } catch (cause) {
    const failure = toApiFailure(cause)
    const ui = useUiStore.getState()
    switch (failure.code) {
      case 'SPACE_PHOTO_LIMIT_EXCEEDED':
      case 'PHOTO_HAS_LOCATION':
      case 'UNSUPPORTED_FILE_TYPE':
      case 'RECORD_LOCKED':
        // 다시 올려도 같은 결과라 이 사진은 초안에서 뺀다
        useDraftStore.getState().removePhoto(photoNo)
        ui.showToast(failureMessage(failure))
        break
      default:
        // 인터넷 끊김·서버 문제: 아직 안 올라감으로 두고 사용자가 다시 올리게 한다
        useDraftStore.getState().patchPhoto(photoNo, { upload: 'pending' })
        ui.showToast(failureMessage(failure))
    }
  }
}

/** 처리를 마친 사진을 초안에 넣고 바로 올린다. 한 공간 5장을 넘으면 넣지 않는다 */
export function addCapturedPhoto(code: SpaceCode, shotType: S['ShotType'], processed: ProcessedPhoto): DraftPhoto | null {
  const store = useDraftStore.getState()
  const space = spaceOf(store.spaces, code)
  if (space.photos.filter((p) => p.upload !== 'mismatch').length >= PHOTO_LIMITS.perSpace) {
    useUiStore.getState().showToast(failureMessage({ status: 409, code: 'SPACE_PHOTO_LIMIT_EXCEEDED', message: '' }))
    return null
  }
  const photo: DraftPhoto = {
    photoNo: newPhotoNo(),
    spaceCode: code,
    shotType,
    upload: 'uploading',
    previewUrl: URL.createObjectURL(processed.blob),
    file: processed.blob,
    clientHash: processed.clientHash,
    capturedAt: processed.capturedAt,
    label: null,
    detailSaved: true,
    mismatchRetried: false,
  }
  store.addPhoto(photo)
  void uploadDraftPhoto(photo.photoNo)
  return photo
}

/** 확정 전 사진 지우기. 서버에 올라간 사진은 서버에서도 지운다 */
export async function discardPhoto(photo: DraftPhoto): Promise<void> {
  if (photo.upload === 'uploaded') await captureService.deleteDraftPhoto(photo.photoNo)
  useDraftStore.getState().removePhoto(photo.photoNo)
}

/** 상세 기록(이름표·글)을 이 기기 초안에 먼저 쓴다. 서버 저장은 flushDetails 에서 한다 */
export function editDetail(photoNo: string, patch: { label?: DraftPhoto['label']; text?: string }): void {
  useDraftStore.getState().patchPhoto(photoNo, { ...patch, detailSaved: false })
}

/** 저장 안 된 상세 기록을 서버에 보낸다. 아직 올라가지 않은 사진 것은 올라간 뒤에 보내진다 */
export async function flushDetails(code: SpaceCode): Promise<void> {
  const space = spaceOf(useDraftStore.getState().spaces, code)
  for (const photo of space.photos) {
    if (photo.upload === 'uploaded') await pushDetailStrict(photo)
  }
}

async function pushDetailStrict(photo: DraftPhoto): Promise<void> {
  if (photo.detailSaved) return
  // 이름표가 없으면 label 칸을 아예 빼서 보낸다(덮어쓰기 저장이라 뜻이 같고, 모형 서버가 null 을 거절하는 것도 피한다)
  const body: { label?: NonNullable<DraftPhoto['label']>; text: string } = { text: photo.text ?? '' }
  if (photo.label) body.label = photo.label
  await captureService.saveDefectDetail(photo.photoNo, body)
  useDraftStore.getState().patchPhoto(photo.photoNo, { detailSaved: true })
}
