import type { DeliverySchemas } from '@/types/api'
import { deliveryClient } from './client'
import { idempotencyHeader } from './idempotency'

type Schemas = DeliverySchemas

/** 링크 값은 주소 한 칸이므로 그대로 넣지 않고 한 번 감싼다 */
const link = (linkToken: string) => `/links/${encodeURIComponent(linkToken)}`

/** 전달확인 서비스(DLV) 호출 모음. 화면은 이 함수를 직접 부르지 않고 hooks/ 의 훅을 거친다(가이드 3단계) */
export const deliveryService = {
  // ---------- 임대인 웹 ----------

  /** openShareLink: 로그인 전 첫 화면 6줄 */
  openShareLink: async (linkToken: string): Promise<Schemas['LinkLandingResponse']> => {
    const { data } = await deliveryClient.get<Schemas['LinkLandingResponse']>(link(linkToken))
    return data
  },

  /** startLandlordLogin: 카카오 이동 주소 받기 */
  startLandlordLogin: async (linkToken: string): Promise<Schemas['LoginStartResponse']> => {
    const { data } = await deliveryClient.post<Schemas['LoginStartResponse']>(`${link(linkToken)}/login-start`)
    return data
  },

  /** recordLoginEvent: 로그인 실패·취소·전화번호 로그인 눌림을 남김(화면에 보이지 않음) */
  recordLoginEvent: async (linkToken: string, kind: Schemas['LoginEventRequest']['kind']): Promise<void> => {
    await deliveryClient.post(`${link(linkToken)}/login-events`, { kind } satisfies Schemas['LoginEventRequest'])
  },

  /** viewSharedRecord: 로그인한 임대인의 기록 열람(열람 줄과 계정 묶기가 따라옴) */
  viewSharedRecord: async (linkToken: string): Promise<Schemas['LandlordRecordView']> => {
    const { data } = await deliveryClient.post<Schemas['LandlordRecordView']>(`${link(linkToken)}/views`)
    return data
  },

  /** uploadObjectionPhoto: 다른 의견에 붙일 사진 올리기 */
  uploadObjectionPhoto: async (linkToken: string, file: Blob): Promise<Schemas['ObjectionPhotoUploadResponse']> => {
    const form = new FormData()
    form.append('file', file, 'objection.jpg')
    const { data } = await deliveryClient.post<Schemas['ObjectionPhotoUploadResponse']>(
      `${link(linkToken)}/objection-photos`,
      form,
    )
    return data
  },

  /** submitLandlordResponse: 받아 보았어요·다른 의견 남기기(쌓기만 함). 같은 키로만 다시 보낸다 */
  submitLandlordResponse: async (
    linkToken: string,
    body: Schemas['LandlordResponseRequest'],
    idempotencyKey: string,
  ): Promise<Schemas['LandlordResponseLine']> => {
    const { data } = await deliveryClient.post<Schemas['LandlordResponseLine']>(`${link(linkToken)}/responses`, body, {
      headers: idempotencyHeader(idempotencyKey),
    })
    return data
  },

  // ---------- 임차인 앱 ----------

  /** getOrCreateShareLink: 링크와 메시지 초안(없으면 만듦) */
  getOrCreateShareLink: async (
    recordId: string,
    draftKind: Schemas['ShareLinkRequest']['draftKind'],
  ): Promise<Schemas['ShareLinkResponse']> => {
    const { data } = await deliveryClient.post<Schemas['ShareLinkResponse']>(`/records/${recordId}/share-link`, {
      draftKind,
    } satisfies Schemas['ShareLinkRequest'])
    return data
  },

  /** recordDelivery: 휴대폰 공유하기로 보낸 뒤 "보냈어요"를 남김 */
  recordDelivery: async (
    recordId: string,
    body: Schemas['DeliveryRequest'],
    idempotencyKey: string,
  ): Promise<Schemas['DeliveryResponse']> => {
    const { data } = await deliveryClient.post<Schemas['DeliveryResponse']>(`/records/${recordId}/deliveries`, body, {
      headers: idempotencyHeader(idempotencyKey),
    })
    return data
  },

  /** getLandlordStatus: 집주인 상태(6단계, 볼 때 계산) */
  getLandlordStatus: async (recordId: string): Promise<Schemas['LandlordStatusResponse']> => {
    const { data } = await deliveryClient.get<Schemas['LandlordStatusResponse']>(`/records/${recordId}/landlord-status`)
    return data
  },

  /** getOwnerPreview: 집주인 화면으로 보기(열람으로 세지 않음) */
  getOwnerPreview: async (recordId: string): Promise<Schemas['LandlordRecordView']> => {
    const { data } = await deliveryClient.get<Schemas['LandlordRecordView']>(`/records/${recordId}/landlord-preview`)
    return data
  },

  /** reissueShareLink: 새 링크 만들기(이전 링크 폐기). 응답이 생기면 409 */
  reissueShareLink: async (recordId: string): Promise<Schemas['ShareLinkResponse']> => {
    const { data } = await deliveryClient.post<Schemas['ShareLinkResponse']>(`/records/${recordId}/share-link/reissue`)
    return data
  },

  /** unbindLinkViewer: 열람 계정 풀기(같은 링크 유지). 응답이 생기면 409 */
  unbindLinkViewer: async (recordId: string): Promise<Schemas['UnbindResponse']> => {
    const { data } = await deliveryClient.delete<Schemas['UnbindResponse']>(`/records/${recordId}/share-link/bound-account`)
    return data
  },
}
