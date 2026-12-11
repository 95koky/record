/** API 명세(record-service-api.yaml) 응답 스키마 확인 부품. 필드 존재와 타입을 확인함. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export const SPACE_CODES = ['ENTRANCE', 'ROOM', 'KITCHEN', 'BATHROOM', 'WINDOW', 'OTHER_ROOM', 'BALCONY', 'CLOSET', 'APPLIANCE'];
export const SPACE_STATUSES = ['DEFECT', 'NO_DEFECT', 'NOT_APPLICABLE'];
export const SHOT_TYPES = ['WIDE', 'CLOSE'];
export const PHASES = ['MOVE_IN', 'ADDITION', 'MOVE_OUT'];
export const HASH_MATCHES = ['MATCH', 'MISMATCH'];
export const DEFECT_LABELS = ['STAIN', 'SCRATCH', 'MOLD', 'NOT_WORKING', 'SMELL', 'OTHER'];

export const expectUuid = (v: unknown): void => { expect(typeof v).toBe('string'); expect(v as string).toMatch(UUID); };
export const expectDate = (v: unknown): void => { expect(typeof v).toBe('string'); expect(v as string).toMatch(DATE); };
export const expectDateTime = (v: unknown): void => { expect(typeof v).toBe('string'); expect(v as string).toMatch(DATE_TIME); };
export const expectEnum = (v: unknown, allowed: string[]): void => { expect(allowed).toContain(v); };
export const expectNullableDateTime = (v: unknown): void => { if (v !== null && v !== undefined) expectDateTime(v); };

export function expectKeys(obj: any, required: string[]): void {
  expect(obj).toBeDefined();
  for (const k of required) expect(obj).toHaveProperty(k);
}

/** PhotoReadUrl */
export function expectPhotoReadUrl(o: any): void {
  expectKeys(o, ['url', 'expiresAt']);
  expect(typeof o.url).toBe('string');
  expectDateTime(o.expiresAt);
  if (o.photoNo !== undefined) expectUuid(o.photoNo);
}

/** TenantPhotoView */
export function expectTenantPhotoView(o: any): void {
  expectKeys(o, ['photoNo', 'phase', 'shotType', 'receivedAt', 'hashMatch', 'lateUpload', 'thumbnail']);
  expectUuid(o.photoNo);
  expectEnum(o.phase, PHASES);
  expectEnum(o.shotType, SHOT_TYPES);
  expectDateTime(o.receivedAt);
  expectNullableDateTime(o.capturedAt);
  expectEnum(o.hashMatch, HASH_MATCHES);
  expect(typeof o.lateUpload).toBe('boolean');
  if (o.label !== null && o.label !== undefined) expectEnum(o.label, DEFECT_LABELS);
  expectPhotoReadUrl(o.thumbnail);
}

/** SpaceProgress */
export function expectSpaceProgress(o: any): void {
  expectKeys(o, ['spaceCode', 'required', 'filled', 'photoCount', 'photos']);
  expectEnum(o.spaceCode, SPACE_CODES);
  expect(typeof o.required).toBe('boolean');
  if (o.status !== null && o.status !== undefined) expectEnum(o.status, SPACE_STATUSES);
  expect(typeof o.filled).toBe('boolean');
  expect(typeof o.photoCount).toBe('number');
  expect(Array.isArray(o.photos)).toBe(true);
  (o.photos as any[]).forEach(expectTenantPhotoView);
}

/** ConfirmedSpaceView (기록 읽기 포트) */
export function expectConfirmedSpaceView(o: any): void {
  expectKeys(o, ['spaceCode', 'status', 'photos']);
  expectEnum(o.spaceCode, SPACE_CODES);
  expectEnum(o.status, SPACE_STATUSES);
  expect(Array.isArray(o.photos)).toBe(true);
  for (const p of o.photos as any[]) {
    expectKeys(p, ['photoNo', 'shotType', 'receivedAt']);
    expectUuid(p.photoNo);
    expectEnum(p.shotType, SHOT_TYPES);
    expectDateTime(p.receivedAt);
  }
}
