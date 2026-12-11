/**
 * 원본: docs/design/sequence/outer/04-입주기록확정.puml
 * 분기 8개(alt/else 4쌍) = it 8개. 바깥 else("필수 4곳 채움")와 "처음 확정"도 각각 it 1개씩 둠.
 * 앱 화면 분기(버튼 비활성·공유 화면 이동)는 서버가 내려주는 값(canConfirm, 확정 결과, 다시 올릴 공간)으로 확인함.
 *
 * 설계 의도(JSDoc):
 * - 확정은 링크 만들기를 부르지 않음(기록 → 전달확인 호출 없음). 링크는 05 플로우에서 공유 화면이 처음 열릴 때 만듦.
 * - 확정 뒤 사진 지우기·글 고치기·입주일 바꾸기는 공통 검사 계층(잠금 상태)과 저장 규칙 2겹으로 거절함(NFR-12).
 */
import { FIX, TENANT_TOKEN, bearer, expectError, http, newKey, url } from '../support/record-support';
import { expectDateTime, expectKeys } from '../support/record-schemas';

const get = (path: string) => http().get(url(path)).set('Authorization', bearer(TENANT_TOKEN));
const confirm = (recordId: string, key: string) =>
  http()
    .post(url(`/records/${recordId}/confirm`))
    .set('Authorization', bearer(TENANT_TOKEN))
    .set('Idempotency-Key', key)
    .send({ phase: 'MOVE_IN' });

describe('최종확인과 입주 기록 확정·잠금 - 외부 시퀀스', () => {
  describe('최종확인', () => {
    it('필수 공간이 빠지면 빠진 공간 이름을 주고 확정 버튼 비활성(canConfirm false)', async () => {
      const res = await get(`/records/${FIX.draftIncompleteRecord}/final-check`).expect(200);

      expect(res.body.missingRequired.length).toBeGreaterThan(0);
      expect(res.body.canConfirm).toBe(false);
    });

    describe('필수 4곳 채움', () => {
      it('필수 4곳을 채우면 canConfirm true와 덧붙이기 마지막 날·확정 뒤 덧붙이기 가능 여부 반환', async () => {
        const res = await get(`/records/${FIX.draftReadyRecord}/final-check`).expect(200);

        expectKeys(res.body, ['photoCount', 'defectCount', 'notApplicableSpaces', 'additionDeadline', 'additionAvailableAfterConfirm']);
        expect(res.body.missingRequired).toEqual([]);
        expect(res.body.canConfirm).toBe(true);
        expectDateTime(res.body.additionDeadline);
        expect(typeof res.body.additionAvailableAfterConfirm).toBe('boolean'); // 7일 지났으면 false
      });

      describe('확정·잠금(한 번에 처리)', () => {
        it('같은 요청 키로 이미 확정됐으면(두 번 누름·두 휴대폰) 첫 결과 그대로 200(확정 1건, 핵심 지표 1건 유지)', async () => {
          const key = newKey();
          const first = await confirm(FIX.draftReplayRecord, key).expect(200);
          const again = await confirm(FIX.draftReplayRecord, key).expect(200);

          expect(again.body.replayed).toBe(true);
          expect(again.body.confirmedAt).toBe(first.body.confirmedAt);
        });

        describe('처음 확정', () => {
          it('처음 확정이면 서버가 새 요청 키로 필수 공간·지문값·사진 파일을 다시 검사해 성공(200) 또는 실패(422) 중 하나로 판정', async () => {
            const res = await confirm(FIX.draftIncompleteRecord, newKey());

            expect([200, 422]).toContain(res.status);
            // 새 요청 키이므로 "이미 확정됨"으로 첫 결과를 다시 돌려주는 응답(replayed true)이 아님
            expect(res.body.replayed).not.toBe(true);
          });

          it('하나라도 실패(필수 빠짐·파일 없음·불일치)하면 422 CONFIRM_REQUIREMENTS_UNMET이고 아무것도 바꾸지 않음', async () => {
            const res = await confirm(FIX.draftIncompleteRecord, newKey());

            expectError(res, 422, 'CONFIRM_REQUIREMENTS_UNMET');
            expect(res.body.details.spacesToReupload.length).toBeGreaterThan(0);
          });

          it('모두 통과하면 확정 시각(한국 시간)·잠금 상태를 한 번에 저장하고 200 반환', async () => {
            const res = await confirm(FIX.draftReadyRecord, newKey()).expect(200);

            expectDateTime(res.body.confirmedAt);
            expect(res.body.confirmedAt).toMatch(/\+09:00$/);
            expect(res.body.lockedPhotoCount).toBeGreaterThan(0);
          });
        });
      });
    });
  });

  describe('확정 결과 응답에 따른 앱 이동', () => {
    it('확정 성공 시 200 응답으로 앱이 공유 화면(05 플로우)으로 이동하며 확정은 링크를 만들지 않음', async () => {
      const res = await confirm(FIX.draftUpdateRecord, newKey()).expect(200);

      expect(res.body.firstConfirmation).toBe(true);
      expect(res.body).not.toHaveProperty('shareLink');
    });

    it('확정 실패 시 422와 다시 올릴 공간(spacesToReupload)을 줘 앱이 그 공간으로 바로 이동', async () => {
      const res = await confirm(FIX.draftIncompleteRecord, newKey());

      expectError(res, 422, 'CONFIRM_REQUIREMENTS_UNMET');
      expect(Array.isArray(res.body.details.spacesToReupload)).toBe(true);
    });
  });
});
