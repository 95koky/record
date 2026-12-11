import type { RecordSchemas } from '@/types/api'
import { recordClient } from './client'
import { idempotencyHeader } from './idempotency'

type S = RecordSchemas

export interface UploadPhotoInput {
  recordId: string
  photoNo: string
  spaceCode: S['SpaceCode']
  spaceStatus: S['SpaceStatus']
  shotType: S['ShotType']
  phase: S['RecordPhase']
  clientHash: string
  capturedAt?: string
  /** 줄이고 위치값을 뺀 최종 파일. 지문값을 계산한 바로 그 blob */
  file: Blob
}

/** 임차인 앞부분 화면(로그인·입주 정보·촬영·확정)이 쓰는 기록 서비스 호출. 화면은 hooks/tenant 의 훅으로만 부른다 */
export const captureService = {
  loginTenantWithKakao: async (body: S['TenantLoginRequest']) =>
    (await recordClient.post<S['TenantLoginResponse']>('/auth/kakao/app-login', body)).data,

  createRecordWithHouseInfo: async (body: S['HouseInfoRequest']) =>
    (await recordClient.post<S['HouseInfoResponse']>('/records', body)).data,

  getProgressBoard: async (recordId: string, phase: 'MOVE_IN' | 'MOVE_OUT' = 'MOVE_IN') =>
    (await recordClient.get<S['ProgressBoardResponse']>(`/records/${recordId}/progress`, { params: { phase } })).data,

  setSpaceStatus: async (recordId: string, spaceCode: S['SpaceCode'], body: S['SpaceStatusRequest']) =>
    (await recordClient.put<S['SpaceStatusResponse']>(`/records/${recordId}/spaces/${spaceCode}/status`, body)).data,

  /** 사진 번호(photoNo)가 같은 요청 키 역할을 한다. 재시도에는 같은 번호와 같은 파일을 쓴다 */
  uploadPhoto: async (input: UploadPhotoInput) => {
    const form = new FormData()
    form.append('file', input.file, `${input.photoNo}.jpg`)
    form.append('photoNo', input.photoNo)
    form.append('spaceCode', input.spaceCode)
    form.append('spaceStatus', input.spaceStatus)
    form.append('shotType', input.shotType)
    form.append('phase', input.phase)
    form.append('clientHash', input.clientHash)
    if (input.capturedAt) form.append('capturedAt', input.capturedAt)
    const response = await recordClient.post<S['PhotoUploadResponse']>(`/records/${input.recordId}/photos`, form, {
      // 큰 사진을 모바일 회선으로 올리는 요청은 기본 10초보다 오래 걸릴 수 있다
      timeout: 60_000,
    })
    return response.data
  },

  deleteDraftPhoto: async (photoNo: string) => {
    await recordClient.delete(`/photos/${photoNo}`)
  },

  saveDefectDetail: async (photoNo: string, body: S['DefectDetailRequest']) =>
    (await recordClient.put<S['DefectDetailResponse']>(`/photos/${photoNo}/detail`, body)).data,

  getFinalCheck: async (recordId: string) =>
    (await recordClient.get<S['FinalCheckResponse']>(`/records/${recordId}/final-check`)).data,

  confirmRecord: async (recordId: string, phase: 'MOVE_IN' | 'MOVE_OUT', idempotencyKey: string) =>
    (
      await recordClient.post<S['ConfirmRecordResponse']>(
        `/records/${recordId}/confirm`,
        { phase },
        { headers: idempotencyHeader(idempotencyKey) },
      )
    ).data,
}
