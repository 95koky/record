/**
 * 원본: docs/design/sequence/outer/09-기록모아보기와퇴거비교.puml
 * 분기 2개(alt 1 + else 1) = it 2개. opt(사진 누름 -> 원본 읽기 주소)는 "퇴거 기록 확정됨" it 안에서 확인함.
 * 퇴거 촬영·퇴거 확정 구간은 분기가 없어 it을 두지 않음(사진 받기·확정 규칙은 inner 사진받기·기록확정 spec이 확인함).
 *
 * 설계 의도(JSDoc): 비교는 나란히 놓기만 함. 달라진 곳 자동 표시·책임·공제 판정 없음. 입주 사진은 그대로 둠.
 */
import { FIX, TENANT_TOKEN, bearer, expectError, http, url } from '../support/record-support';
import { expectKeys, expectPhotoReadUrl, expectTenantPhotoView } from '../support/record-schemas';

const get = (path: string) => http().get(url(path)).set('Authorization', bearer(TENANT_TOKEN));

describe('기록 모아 보기와 퇴거 촬영·확정·나란히 비교 - 외부 시퀀스', () => {
  describe('입주·퇴거 나란히 비교', () => {
    it('퇴거 기록 확정 전이면 409 MOVE_OUT_NOT_CONFIRMED(비교 불가, 퇴거 확정 먼저)', async () => {
      expectError(await get(`/records/${FIX.moveOutPendingRecord}/comparison`), 409, 'MOVE_OUT_NOT_CONFIRMED');
    });

    it('퇴거 기록 확정됨이면 같은 공간·같은 사진 종류끼리 짝지은 목록과 읽기 주소를 200으로 반환', async () => {
      const res = await get(`/records/${FIX.moveOutConfirmedRecord}/comparison`).expect(200);

      expectKeys(res.body, ['recordId', 'pairs', 'additions']);
      for (const pair of res.body.pairs as any[]) {
        expectKeys(pair, ['spaceCode', 'shotType']);
        if (pair.moveIn) expectTenantPhotoView(pair.moveIn);
        if (pair.moveOut) expectTenantPhotoView(pair.moveOut);
        if (!pair.moveIn) expect(pair.noMoveInRecord).toBe(true); // 짝 없는 공간은 "입주 기록 없음"
      }
      // 책임·공제 판정 문구 없음
      expect(JSON.stringify(res.body)).not.toMatch(/공제|책임/);

      // opt 사진 누름: 기록 주인에게 원본 짧은 기한 읽기 주소를 200으로 발급
      const original = await get(`/photos/${FIX.draftPhotoNo}/original-url`).expect(200);
      expectPhotoReadUrl(original.body);
    });
  });
});
