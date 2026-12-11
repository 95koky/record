/**
 * 원본: docs/design/sequence/inner/record-기록모아보기.puml
 * 분기 2개(원본 읽기 주소 구간 alt 1 + else 1) = it 2개.
 * "모아 보기" 구간은 분기가 없어 it을 두지 않음(응답 스키마는 api-schema.spec.ts의 getMyRecords가 확인함).
 *
 * 설계 의도(JSDoc):
 * - 계정 번호는 요청에 싣지 않고 로그인 정보에서 꺼냄. 기록 주인 검사는 Service가 요청마다 다시 함.
 * - 사진은 짧은 기한 읽기 주소로 클라이언트가 직접 읽음(서버는 주소만 발급).
 */
import { FIX, TENANT_TOKEN, bearer, expectError, http, url } from '../support/record-support';
import { expectPhotoReadUrl } from '../support/record-schemas';

describe('record - 기록 모아 보기', () => {
  describe('원본 읽기 주소', () => {
    it('기록 주인이 아닐 때 403 FORBIDDEN_NOT_OWNER 거절(다른 계정 기록)', async () => {
      const res = await http()
        .get(url(`/photos/${FIX.otherOwnerPhotoNo}/original-url`))
        .set('Authorization', bearer(TENANT_TOKEN));

      expectError(res, 403, 'FORBIDDEN_NOT_OWNER');
      // 다른 계정 기록에는 읽기 주소를 발급하지 않음
      expect(res.body).not.toHaveProperty('url');
    });

    it('기록 주인일 때 200과 원본 짧은 기한 읽기 주소 반환', async () => {
      const res = await http()
        .get(url(`/photos/${FIX.draftPhotoNo}/original-url`))
        .set('Authorization', bearer(TENANT_TOKEN))
        .expect(200);

      expectPhotoReadUrl(res.body);
      // 기한은 600초 [가정]이라 발급 시각보다 뒤임
      expect(new Date(res.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    });
  });
});
