import { useCallback, useEffect, useRef, useState } from 'react'
import { captureService } from '@/services/api/captureService'
import { toApiFailure } from '@/services/api/errors'
import { failureMessage } from '@/features/capture/messages'
import type { UploadState } from '@/features/capture/draftTypes'
import type { SpaceCode } from '@/features/capture/spaces'
import { PHOTO_LIMITS, type ProcessedPhoto } from '@/features/photo'
import { useUiStore } from '@/store'
import type { RecordSchemas } from '@/types/api'
import { newPhotoNo, statusForUpload } from './usePhotoUpload'

type S = RecordSchemas

/** 추가 기록(ADDITION)과 퇴거(MOVE_OUT)처럼 입주 초안과 따로 가는 촬영의 사진 한 장 */
export interface PhaseShot {
  photoNo: string
  spaceCode: SpaceCode
  shotType: S['ShotType']
  state: UploadState
  previewUrl?: string
  thumbUrl?: string
  blob?: Blob
  clientHash?: string
  capturedAt?: string
  retried?: boolean
}

interface Options {
  recordId: string | undefined
  phase: 'ADDITION' | 'MOVE_OUT'
  /** 서버에 이미 있는 이 시점 사진(이어 찍기) */
  initial?: PhaseShot[]
}

/**
 * 한 시점(추가·퇴거)의 사진을 화면 안에서 모으고 올린다. 입주 초안 저장소는 건드리지 않는다.
 * 사진 번호가 요청 키 역할이라 같은 사진을 다시 올려도 안전하다(부록 B-1).
 */
export function usePhaseShots({ recordId, phase, initial }: Options) {
  const [shots, setShots] = useState<PhaseShot[]>(initial ?? [])
  const shotsRef = useRef(shots)
  shotsRef.current = shots

  const patch = useCallback((photoNo: string, change: Partial<PhaseShot>) => {
    setShots((list) => list.map((shot) => (shot.photoNo === photoNo ? { ...shot, ...change } : shot)))
  }, [])

  const upload = useCallback(
    async (shot: PhaseShot) => {
      if (!recordId || !shot.blob || !shot.clientHash) return
      patch(shot.photoNo, { state: 'uploading' })
      const send = () =>
        captureService.uploadPhoto({
          recordId,
          photoNo: shot.photoNo,
          spaceCode: shot.spaceCode,
          spaceStatus: statusForUpload(null, shot.shotType),
          shotType: shot.shotType,
          phase,
          clientHash: shot.clientHash!,
          capturedAt: shot.capturedAt,
          file: shot.blob!,
        })
      try {
        let result = await send()
        // 지문값이 서로 다르면 같은 사진을 1회 자동으로 다시 올린다(업로드 설계)
        if (result.hashMatch === 'MISMATCH' && !shot.retried) {
          patch(shot.photoNo, { retried: true })
          result = await send()
        }
        if (result.hashMatch === 'MATCH') patch(shot.photoNo, { state: 'uploaded', blob: undefined })
        else patch(shot.photoNo, { state: 'mismatch' })
      } catch (cause) {
        const failure = toApiFailure(cause)
        useUiStore.getState().showToast(failureMessage(failure))
        if (['SPACE_PHOTO_LIMIT_EXCEEDED', 'PHOTO_HAS_LOCATION', 'UNSUPPORTED_FILE_TYPE', 'RECORD_LOCKED'].includes(failure.code)) {
          // 다시 올려도 같은 결과라 이 사진은 뺀다
          setShots((list) => list.filter((item) => item.photoNo !== shot.photoNo))
        } else {
          patch(shot.photoNo, { state: 'pending' })
        }
      }
    },
    [patch, phase, recordId],
  )

  /** 처리를 마친 사진을 넣고 바로 올린다. 한 공간 5장을 넘으면 넣지 않는다 */
  const add = useCallback(
    (spaceCode: SpaceCode, shotType: S['ShotType'], processed: ProcessedPhoto): PhaseShot | null => {
      const inSpace = shotsRef.current.filter((shot) => shot.spaceCode === spaceCode && shot.state !== 'mismatch')
      if (inSpace.length >= PHOTO_LIMITS.perSpace) {
        useUiStore.getState().showToast(failureMessage({ status: 409, code: 'SPACE_PHOTO_LIMIT_EXCEEDED', message: '' }))
        return null
      }
      const shot: PhaseShot = {
        photoNo: newPhotoNo(),
        spaceCode,
        shotType,
        state: 'uploading',
        previewUrl: URL.createObjectURL(processed.blob),
        blob: processed.blob,
        clientHash: processed.clientHash,
        capturedAt: processed.capturedAt,
      }
      setShots((list) => [...list, shot])
      void upload(shot)
      return shot
    },
    [upload],
  )

  const retry = useCallback(
    (photoNo: string) => {
      const shot = shotsRef.current.find((item) => item.photoNo === photoNo)
      if (shot) void upload(shot)
    },
    [upload],
  )

  /** 확정 전 사진 지우기. 서버에 올라간 사진은 서버에서도 지운다. 지우지 못하면 false */
  const remove = useCallback(async (photoNo: string): Promise<boolean> => {
    const shot = shotsRef.current.find((item) => item.photoNo === photoNo)
    if (!shot) return true
    try {
      if (shot.state === 'uploaded') await captureService.deleteDraftPhoto(photoNo)
    } catch (cause) {
      useUiStore.getState().showToast(failureMessage(toApiFailure(cause)))
      return false
    }
    if (shot.previewUrl) URL.revokeObjectURL(shot.previewUrl)
    setShots((list) => list.filter((item) => item.photoNo !== photoNo))
    return true
  }, [])

  useEffect(
    () => () => {
      for (const shot of shotsRef.current) if (shot.previewUrl) URL.revokeObjectURL(shot.previewUrl)
    },
    [],
  )

  const settled = shots.length > 0 && shots.every((shot) => shot.state === 'uploaded')
  return { shots, add, retry, remove, settled }
}
