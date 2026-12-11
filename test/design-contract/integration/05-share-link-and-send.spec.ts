import { agent, API, asTenant, fx, uuid, expectDateTime, expectErrorBody, expectShareLinkBody } from '../delivery-service/support';

/**
 * 원본: docs/design/sequence/outer/05-공유링크만들기와보내기.puml (alt 2쌍 = it 4개, opt는 해당 it 안에 흡수)
 * 서버는 메시지를 보내지 않음(휴대폰 공유하기는 앱 안 처리). 확정은 링크 만들기를 부르지 않음.
 * 임대인 전화번호는 받지도 저장하지도 않음. 서비스 간 호출은 전달확인 → 기록 읽기 포트(읽기만, 함수 호출)뿐이며
 * HTTP가 아니므로 이 파일은 DLV 공개 API만 두드림.
 */
describe('공유 링크 만들기와 보내기 - 외부 시퀀스', () => {
  describe('공유 화면 처음 열기: 링크와 메시지 초안', () => {
    const open = (recordId: string, token?: string) =>
      asTenant(agent().post(`${API}/records/${recordId}/share-link`), token).send({ draftKind: 'FIRST' });

    it('기록 주인이 아니거나 확정 전이면 링크를 만들지 않고 거절(403 또는 409)', async () => {
      const notOwner = await open(fx.recordId, fx.otherTenantToken).expect(403);
      expectErrorBody(notOwner.body, 'FORBIDDEN_NOT_OWNER');
      const unconfirmed = await open(fx.unconfirmedRecordId).expect(409);
      expectErrorBody(unconfirmed.body, 'RECORD_NOT_CONFIRMED');
      expect(unconfirmed.body).not.toHaveProperty('linkUrl');
    });

    it('기록 주인이고 확정됐으면 200과 고정 링크·메시지 초안 반환(링크 없으면 이때 만들고 이후 같은 링크)', async () => {
      const res = await open(fx.noLinkRecordId).expect(200); // opt: 처음 열기면 32자 이상 링크 생성
      expectShareLinkBody(res.body);
      expect(res.body.messageDraft.text).toContain('새로 입주한 분이 보냈어요');
      // 임대인 전화번호·임차인 이름은 초안에 없음
      expect(res.body.messageDraft.text).not.toMatch(/01\d-?\d{3,4}-?\d{4}/);
      const again = await open(fx.noLinkRecordId).expect(200);
      expect(again.body.linkUrl).toBe(res.body.linkUrl);
    });
  });

  describe('링크 보내기와 보냈다고 남기기', () => {
    it('"보냈어요"를 고르면 보낸 수단·보낸 시각이 저장되고 201 반환(앱이 확인 알림 예약)', async () => {
      const res = await asTenant(agent().post(`${API}/records/${fx.recordId}/deliveries`))
        .set('Idempotency-Key', uuid(501))
        .send({ channel: 'KAKAOTALK', round: 'FIRST' })
        .expect(201);
      expect(res.body.channel).toBe('KAKAOTALK');
      expectDateTime(res.body.sentAt); // 앱은 이 시각 기준 8시간·1일·3일째로 알림을 예약함
      const status = await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-status`)).expect(200);
      expect(status.body.lastSentAt).not.toBeNull();
    });

    it('"나중에 보낼게요" 또는 공유하기를 닫으면 서버 호출이 없고 상태는 "아직 안 보냄"(NOT_SENT) 그대로', async () => {
      // 이 분기에서 앱은 서버를 부르지 않음(자동으로 보냈다고 남기지 않음) → 보냄 줄이 없음을 확인
      const status = await asTenant(agent().get(`${API}/records/${fx.notSentRecordId}/landlord-status`)).expect(200);
      expect(status.body.stage).toBe('NOT_SENT');
      expect(status.body.lastSentAt ?? null).toBeNull();
    });
  });
});
