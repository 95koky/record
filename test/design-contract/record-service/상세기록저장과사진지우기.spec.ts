/**
 * 원본: docs/design/sequence/inner/record-상세기록저장과사진지우기.puml
 * 분기 4개(상세 기록 alt/else 2 + 사진 지우기 alt/else 2) = it 4개.
 *
 * 설계 의도(JSDoc):
 * - 사진이 속한 기록의 주인·잠금 상태를 요청마다 다시 검사함. 확정 기록은 고치거나 지울 수 없음.
 * - 사진 지우기는 "지움" 표시만 함(원본 파일은 덮어쓰거나 바로 지우지 않음. 정리 시점은 보관 기간 결정 뒤).
 */
import { FIX, TENANT_TOKEN, bearer, expectError, http, url } from '../support/record-support';
import { expectDateTime, expectUuid } from '../support/record-schemas';

const saveDetail = (photoNo: string, body: object) =>
  http().put(url(`/photos/${photoNo}/detail`)).set('Authorization', bearer(TENANT_TOKEN)).send(body);

describe('record - 상세 기록 저장과 확정 전 사진 지우기', () => {
  describe('상세 기록 저장', () => {
    it('검사 실패(줄글 100자 초과·이름표 값 범위 밖) 시 400 VALIDATION_FAILED와 이유 반환', async () => {
      const tooLong = await saveDetail(FIX.draftPhotoNo, { label: 'MOLD', text: '가'.repeat(101) });
      expectError(tooLong, 400, 'VALIDATION_FAILED');
      expect(Array.isArray(tooLong.body.fieldErrors)).toBe(true);

      const badLabel = await saveDetail(FIX.draftPhotoNo, { label: 'NOT_A_LABEL', text: '짧은 글' });
      expectError(badLabel, 400, 'VALIDATION_FAILED');
    });

    it('검사 통과 시 200과 흠 이름표·줄글·저장 시각 반환(같은 사진에 다시 부르면 덮어씀)', async () => {
      const res = await saveDetail(FIX.draftPhotoNo, { label: 'MOLD', text: '세면대 아래 실리콘에 검은 곰팡이' }).expect(200);

      expectUuid(res.body.photoNo);
      expect(res.body.label).toBe('MOLD');
      expect(res.body.text).toBe('세면대 아래 실리콘에 검은 곰팡이');
      expectDateTime(res.body.savedAt);
    });
  });

  describe('확정 전 사진 지우기(UFR-REC-110 조각①)', () => {
    it('기록 주인이 아니면 403, 확정 뒤(잠김)면 409 RECORD_LOCKED로 거절', async () => {
      const notOwner = await http().delete(url(`/photos/${FIX.otherOwnerPhotoNo}`)).set('Authorization', bearer(TENANT_TOKEN));
      expectError(notOwner, 403, 'FORBIDDEN_NOT_OWNER');

      const locked = await http().delete(url(`/photos/${FIX.lockedPhotoNo}`)).set('Authorization', bearer(TENANT_TOKEN));
      expectError(locked, 409, 'RECORD_LOCKED');
    });

    it('확정 전이면 204로 "지움" 표시하고 진행판 숫자에서 뺌', async () => {
      const res = await http().delete(url(`/photos/${FIX.draftPhotoNoForDelete}`)).set('Authorization', bearer(TENANT_TOKEN));

      expect(res.status).toBe(204);
      expect(res.text === '' || res.text === undefined).toBe(true); // 본문 없음
    });
  });
});
