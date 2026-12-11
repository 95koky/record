/**
 * 원본: docs/design/sequence/inner/record-나란히비교.puml
 * 분기 3개(alt 1 + else 2) = it 3개.
 *
 * 설계 의도(JSDoc): 비교는 나란히 놓기만 함. 달라진 곳 자동 표시·책임 판정 없음(MVP AI 없음).
 */
import { FIX, TENANT_TOKEN, bearer, expectError, http, url } from '../support/record-support';
import { expectKeys, expectTenantPhotoView, expectUuid } from '../support/record-schemas';

const compare = (recordId: string) =>
  http().get(url(`/records/${recordId}/comparison`)).set('Authorization', bearer(TENANT_TOKEN));

describe('record - 입주·퇴거 나란히 비교', () => {
  it('기록 주인이 아닐 때 403 FORBIDDEN_NOT_OWNER 거절', async () => {
    expectError(await compare(FIX.otherOwnerRecord), 403, 'FORBIDDEN_NOT_OWNER');
  });

  it('퇴거 기록 확정 전이면 409 MOVE_OUT_NOT_CONFIRMED(퇴거 확정 먼저) 반환', async () => {
    expectError(await compare(FIX.moveOutPendingRecord), 409, 'MOVE_OUT_NOT_CONFIRMED');
  });

  it('비교 가능하면 200과 짝 목록·읽기 주소 반환(달라진 곳·책임 판정 필드 없음)', async () => {
    const res = await compare(FIX.moveOutConfirmedRecord).expect(200);

    expectKeys(res.body, ['recordId', 'pairs', 'additions']);
    expectUuid(res.body.recordId);
    for (const pair of res.body.pairs as any[]) {
      expectKeys(pair, ['spaceCode', 'shotType']);
      if (pair.moveIn) expectTenantPhotoView(pair.moveIn); // 짧은 기한 읽기 주소 포함
      if (pair.moveOut) expectTenantPhotoView(pair.moveOut);
      // 짝 없는 공간은 "입주 기록 없음"으로 표시
      if (!pair.moveIn) expect(pair.noMoveInRecord).toBe(true);
    }
    (res.body.additions as any[]).forEach(expectTenantPhotoView);
    expect(res.body).not.toHaveProperty('differences');
    expect(res.body).not.toHaveProperty('liability');
  });
});
