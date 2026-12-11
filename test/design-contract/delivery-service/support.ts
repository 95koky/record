/**
 * delivery-service 행위 계약 테스트 공용 부품(실행하지 않는 참고 자료).
 * - 서비스 주소·토큰·시험용 값은 모두 환경변수로 넣음. 기본값은 명백한 가짜 값임.
 * - 시험용 값(기록·링크·계정)은 구현 단계의 시험 데이터 준비 스크립트가 만들어 환경변수로 넘긴다는 가정임.
 */
import request from 'supertest';

export const DLV_URL = process.env.DELIVERY_SERVICE_URL || 'http://localhost:8000';
export const REC_URL = process.env.RECORD_SERVICE_URL || 'http://localhost:8000';
/** API 명세의 servers 항목이 `/api`로 끝남. 서버 주소에 이미 포함하면 빈 값으로 둠 */
export const API = process.env.API_BASE_PATH ?? '/api';
/** 기록 서비스 쪽 접두어(기록 서비스 시험 부품의 RECORD_API_PREFIX와 같은 이름·기본값) */
export const REC_API = process.env.RECORD_API_PREFIX ?? '/api';

/**
 * 시험 데이터 상태표(구현 단계의 시험 데이터 준비 스크립트가 이 상태로 만들어 둔다는 가정)
 * | 값                        | 상태                                                              |
 * |---------------------------|-------------------------------------------------------------------|
 * | recordId / linkToken      | 확정됨, 사용 중 링크, landlordSession 계정에 묶임, 응답 없음(응답 시험이 쌓음) |
 * | noLinkRecordId            | 확정됨, 링크 아직 없음                                              |
 * | unconfirmedRecordId       | 확정 전                                                            |
 * | notSentRecordId           | 확정됨, 링크는 있으나 보냄 줄·열람 없음                              |
 * | boundRecordId             | 확정됨, 링크가 다른 계정에 묶인 상태, 응답 없음(계정 풀기 시험 대상)   |
 * | respondedRecordId         | 응답 줄이 1개 이상 있음(링크 고치기가 막힘)                           |
 * | reissueRecordId           | 새 링크 만들기 전용(이전 링크가 폐기되므로 다른 시험과 나눠 씀)        |
 * | unboundLinkToken          | 묶인 계정이 없는 사용 중 링크(처음 열람 시험 전용)                    |
 * | revokedLinkToken          | 폐기된 링크 / unknownLinkToken: 없는 링크                           |
 * | additionOpen/ExpiredRecordId | 확정 후 7일 안 / 8일째 0시 이후                                   |
 */
export const fx = {
  // 로그인 정보(가짜 값)
  tenantToken: process.env.TEST_TENANT_TOKEN || 'fake-tenant-token-0001',
  otherTenantToken: process.env.TEST_OTHER_TENANT_TOKEN || 'fake-tenant-token-0002',
  landlordSession: process.env.TEST_LANDLORD_SESSION || 'fake-landlord-session-0001',
  ownerSession: process.env.TEST_OWNER_SESSION || 'fake-owner-session-0001',
  otherLandlordSession: process.env.TEST_OTHER_LANDLORD_SESSION || 'fake-landlord-session-0002',
  // 기록 번호(가짜 UUID)
  recordId: process.env.TEST_RECORD_ID || '3f2b8c1e-6a4d-4e2f-9b7a-1c2d3e4f5a6b',
  unconfirmedRecordId: process.env.TEST_UNCONFIRMED_RECORD_ID || '00000000-0000-4000-8000-0000000000a1',
  noLinkRecordId: process.env.TEST_NO_LINK_RECORD_ID || '00000000-0000-4000-8000-0000000000a2',
  respondedRecordId: process.env.TEST_RESPONDED_RECORD_ID || '00000000-0000-4000-8000-0000000000a3',
  notSentRecordId: process.env.TEST_NOT_SENT_RECORD_ID || '00000000-0000-4000-8000-0000000000a5',
  additionExpiredRecordId: process.env.TEST_ADDITION_EXPIRED_RECORD_ID || '00000000-0000-4000-8000-0000000000a6',
  additionOpenRecordId: process.env.TEST_ADDITION_OPEN_RECORD_ID || '00000000-0000-4000-8000-0000000000a7',
  reissueRecordId: process.env.TEST_REISSUE_RECORD_ID || '00000000-0000-4000-8000-0000000000a8',
  boundRecordId: process.env.TEST_BOUND_RECORD_ID || '00000000-0000-4000-8000-0000000000a4',
  // 링크 값(가짜, 32자 이상)
  linkToken: process.env.TEST_LINK_TOKEN || 'q8ZtM3vR0pLw6YbN2xKc4HsD7fJa9GeU',
  unboundLinkToken: process.env.TEST_UNBOUND_LINK_TOKEN || 'unboundUnboundUnboundUnbound00000CC',
  revokedLinkToken: process.env.TEST_REVOKED_LINK_TOKEN || 'revokedRevokedRevokedRevoked0000AA',
  unknownLinkToken: 'unknownUnknownUnknownUnknown00000BB',
  // 사진 키(가짜)
  photoKey: 'dlv/fake/obj_01.jpg',
};

export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** 임차인 앱 요청: Authorization Bearer */
export function asTenant<T extends request.Test>(req: T, token: string = fx.tenantToken): T {
  return req.set('Authorization', `Bearer ${token}`) as T;
}

/** 임대인 웹 요청: bj_session 쿠키 */
export function asLandlord<T extends request.Test>(req: T, session: string = fx.landlordSession): T {
  return req.set('Cookie', `bj_session=${session}`) as T;
}

export const agent = (): ReturnType<typeof request> => request(DLV_URL);

// ---------- 응답 모양 확인 부품(API 명세의 components/schemas) ----------

const ERROR_CODES = [
  'UNAUTHENTICATED', 'FORBIDDEN_NOT_OWNER', 'VALIDATION_FAILED', 'IDEMPOTENCY_KEY_REQUIRED',
  'IDEMPOTENCY_KEY_REUSED', 'RESOURCE_NOT_FOUND', 'INTERNAL_ERROR', 'CONSENT_REQUIRED', 'UNDER_AGE_14',
  'KAKAO_AUTH_FAILED', 'IDP_UNAVAILABLE', 'RECORD_LOCKED', 'SPACE_PHOTO_LIMIT_EXCEEDED',
  'UNSUPPORTED_FILE_TYPE', 'PHOTO_HAS_LOCATION', 'PHOTO_STORE_FAILED', 'SPACE_STATUS_NOT_ALLOWED',
  'CONFIRM_REQUIREMENTS_UNMET', 'ADDITION_PERIOD_ENDED', 'RECORD_NOT_CONFIRMED', 'MOVE_OUT_NOT_CONFIRMED',
  'LINK_UNAVAILABLE', 'LINK_BOUND_TO_OTHER_ACCOUNT', 'NOT_BOUND_ACCOUNT', 'OWNER_PREVIEW_ONLY',
  'LANDLORD_ALREADY_RESPONDED', 'DEPENDENCY_UNAVAILABLE',
];

export function expectErrorBody(body: any, code?: string): void {
  expect(typeof body.code).toBe('string');
  expect(ERROR_CODES).toContain(body.code);
  if (code) expect(body.code).toBe(code);
  expect(typeof body.message).toBe('string');
  expect(typeof body.traceId).toBe('string');
}

export function expectDateTime(v: unknown): void {
  expect(typeof v).toBe('string');
  expect(Number.isNaN(Date.parse(v as string))).toBe(false);
}

export function expectPhotoReadUrl(p: any): void {
  expect(typeof p.url).toBe('string');
  expectDateTime(p.expiresAt);
}

export function expectShareLinkBody(body: any): void {
  expect(typeof body.linkUrl).toBe('string');
  expect(body.linkUrl).toMatch(/\/l\/[A-Za-z0-9_-]{32,64}$/);
  expectDateTime(body.linkCreatedAt);
  expect(typeof body.messageDraft.text).toBe('string');
  expect(typeof body.messageDraft.defectCount).toBe('number');
  expect(typeof body.messageDraft.omittedDefectCount).toBe('number');
  expect(body.messageDraft.defectCount).toBeLessThanOrEqual(10);
}

export function expectLandlordRecordView(body: any, mode: 'LANDLORD' | 'OWNER_PREVIEW'): void {
  expect(body.mode).toBe(mode);
  expect(typeof body.respondEnabled).toBe('boolean');
  expect(body.respondEnabled).toBe(mode === 'LANDLORD');
  expect(typeof body.address).toBe('string');
  expect(body.moveInDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expectDateTime(body.moveInConfirmedAt);
  expect(Array.isArray(body.firstRecord)).toBe(true);
  expect(Array.isArray(body.additions)).toBe(true);
  expect(Array.isArray(body.myResponses)).toBe(true);
  for (const space of body.firstRecord) {
    expect(typeof space.spaceCode).toBe('string');
    expect(['DEFECT', 'NO_DEFECT', 'NOT_APPLICABLE']).toContain(space.status);
    for (const photo of space.photos) {
      expect(typeof photo.photoNo).toBe('string');
      expect(['WIDE', 'CLOSE']).toContain(photo.shotType);
      expectDateTime(photo.receivedAt);
      expectPhotoReadUrl(photo.thumbnail);
      // 임대인 화면에는 "늦게 올라감" 표시·지문값 대조 결과·임차인 이름을 넣지 않음
      expect(photo).not.toHaveProperty('late');
      expect(photo).not.toHaveProperty('hashMatch');
    }
  }
}

export function expectResponseLine(line: any): void {
  expect(typeof line.responseId).toBe('string');
  expect(['ACKNOWLEDGED', 'OBJECTION']).toContain(line.kind);
  expect(['ALL', 'ITEM']).toContain(line.target.scope);
  expectDateTime(line.respondedAt);
  if (line.text !== null && line.text !== undefined) expect(line.text.length).toBeLessThanOrEqual(300);
}
