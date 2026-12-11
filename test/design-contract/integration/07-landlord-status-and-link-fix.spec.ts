import { agent, API, asTenant, fx, expectErrorBody, expectShareLinkBody } from '../delivery-service/support';

/**
 * 원본: docs/design/sequence/outer/07-임대인상태보기와링크고치기.puml (alt/else 키워드 8개 = it 8개, opt는 흡수)
 * 상태 6단계·응답 없음(첫 열람 5일 뒤)은 저장하지 않고 볼 때 서비스 시계로 계산(P5).
 * 확인 알림(8시간·1일·3일)은 앱이 예약·취소함 → 서버 호출이 없으므로 시험 대상 아님. 서버 → 휴대폰 알림 발송 없음.
 * 섹션 "집주인 화면으로 보기"는 alt가 없어 it 0개 → delivery-service/api-schema.spec.ts의 getOwnerPreview에서 확인.
 */
describe('임대인 상태 보기와 링크 고치기 - 외부 시퀀스', () => {
  describe('임대인 상태 보기(앱 열 때 맨 위 카드)', () => {
    it('기록 주인이 아니면 403으로 거절', async () => {
      const res = await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-status`), fx.otherTenantToken).expect(403);
      expectErrorBody(res.body, 'FORBIDDEN_NOT_OWNER');
    });

    it('기록 주인이면 200과 상태 단계·열람 시각·응답 내용·링크 고치기 가능 여부 반환', async () => {
      const res = await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-status`)).expect(200);
      expect(['NOT_SENT', 'SENT_NOT_VIEWED', 'VIEWED_AWAITING', 'VIEWED_NO_RESPONSE', 'ACKNOWLEDGED', 'OBJECTED']).toContain(res.body.stage);
      expect(typeof res.body.canFixLink).toBe('boolean');
      expect(Array.isArray(res.body.responses)).toBe(true);
      // opt 열람 확인됨: 앱이 남은 확인 알림을 취소함(앱 안 처리). 서버는 열람 시각만 내려줌
      if (res.body.stage !== 'NOT_SENT' && res.body.stage !== 'SENT_NOT_VIEWED') {
        expect(res.body.firstViewedAt).not.toBeNull();
      }
    });
  });

  describe('링크 고치기(응답 전에만)', () => {
    describe('"집주인이 아닌 사람이 먼저 열었어요"(열람 계정 풀기, UFR-DLV-110)', () => {
      const unbind = (recordId: string, token?: string) =>
        asTenant(agent().delete(`${API}/records/${recordId}/share-link/bound-account`), token);

      it('요청은 로그인한 기록 주인만 할 수 있음(공통 검사: 로그인·기록 주인)', async () => {
        const anon = await agent().delete(`${API}/records/${fx.boundRecordId}/share-link/bound-account`).expect(401);
        expectErrorBody(anon.body, 'UNAUTHENTICATED');
        const other = await unbind(fx.boundRecordId, fx.otherTenantToken).expect(403);
        expectErrorBody(other.body, 'FORBIDDEN_NOT_OWNER');
      });

      it('응답 있음이면 409 LANDLORD_ALREADY_RESPONDED로 거절', async () => {
        const res = await unbind(fx.respondedRecordId).expect(409);
        expectErrorBody(res.body, 'LANDLORD_ALREADY_RESPONDED');
        expect(res.body.message).toContain('이미 응답');
      });

      it('응답 없음이면 묶인 계정만 풀고 같은 링크 유지, 이전 열람·시도 기록은 지우지 않고 200', async () => {
        const res = await unbind(fx.boundRecordId).expect(200);
        expect(typeof res.body.linkUrl).toBe('string');
        const status = await asTenant(agent().get(`${API}/records/${fx.boundRecordId}/landlord-status`)).expect(200);
        expect(status.body.viewCount).toBeGreaterThanOrEqual(1);
      });
    });

    describe('"링크를 잘못 보냈어요"(새 링크 만들기, UFR-DLV-030)', () => {
      const reissue = (recordId: string, token?: string) =>
        asTenant(agent().post(`${API}/records/${recordId}/share-link/reissue`), token);

      it('요청은 로그인한 기록 주인만 할 수 있음(공통 검사: 로그인·기록 주인)', async () => {
        const anon = await agent().post(`${API}/records/${fx.recordId}/share-link/reissue`).expect(401);
        expectErrorBody(anon.body, 'UNAUTHENTICATED');
        const other = await reissue(fx.recordId, fx.otherTenantToken).expect(403);
        expectErrorBody(other.body, 'FORBIDDEN_NOT_OWNER');
      });

      it('응답 있음이면 409 LANDLORD_ALREADY_RESPONDED로 거절(이유 한 줄)', async () => {
        const res = await reissue(fx.respondedRecordId).expect(409);
        expectErrorBody(res.body, 'LANDLORD_ALREADY_RESPONDED');
      });

      it('응답 없음이면 이전 링크를 폐기하고 새 링크와 메시지 초안을 201로 반환(보내기 화면으로 이동)', async () => {
        const res = await reissue(fx.reissueRecordId).expect(201);
        expectShareLinkBody(res.body);
      });
    });
  });
});
