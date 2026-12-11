import { agent, API, asTenant, fx, uuid, expectErrorBody, expectDateTime } from './support';

/**
 * 원본: docs/design/sequence/inner/delivery-보냄기록.puml (alt 1 + else 1 = it 2개)
 * 규칙: 휴대폰 공유하기·"보내셨나요?" 묻기·확인 알림 예약은 앱 안 처리. 서버는 보낸 수단·시각만 저장.
 * "보냈다고 남기기"는 임차인이 스스로 남긴 값이며, 서비스가 확인한 사실은 임대인 로그인 열람부터임.
 */
describe('delivery - 보냈다고 남기기', () => {
  const send = (recordId: string, body: object, key: string, token?: string) =>
    asTenant(agent().post(`${API}/records/${recordId}/deliveries`), token)
      .set('Idempotency-Key', key)
      .send(body);

  it('링크가 없거나 폐기됐거나 기록 주인이 아니면 거절(404 LINK_UNAVAILABLE / 403)', async () => {
    const noLink = await send(fx.noLinkRecordId, { channel: 'KAKAOTALK', round: 'FIRST' }, uuid(201)).expect(404);
    expectErrorBody(noLink.body, 'LINK_UNAVAILABLE');

    const notOwner = await send(fx.recordId, { channel: 'KAKAOTALK', round: 'FIRST' }, uuid(202), fx.otherTenantToken).expect(403);
    expectErrorBody(notOwner.body, 'FORBIDDEN_NOT_OWNER');
  });

  it('정상이면 201과 보낸 수단·보낸 시각(서비스 시계) 반환, 같은 요청 키는 1줄만 남음', async () => {
    const key = uuid(203);
    const first = await send(fx.recordId, { channel: 'KAKAOTALK', round: 'FIRST' }, key).expect(201);
    expect(first.body.channel).toBe('KAKAOTALK');
    expect(first.body.round).toBe('FIRST');
    expect(first.body.replayed).toBe(false);
    expectDateTime(first.body.sentAt);

    const again = await send(fx.recordId, { channel: 'KAKAOTALK', round: 'FIRST' }, key).expect(200);
    expect(again.body.replayed).toBe(true);
    expect(again.body.deliveryId).toBe(first.body.deliveryId);
    expect(again.body.sentAt).toBe(first.body.sentAt);

    // 같은 키 + 다른 본문은 422
    const reused = await send(fx.recordId, { channel: 'SMS', round: 'FIRST' }, key).expect(422);
    expectErrorBody(reused.body, 'IDEMPOTENCY_KEY_REUSED');
  });
});
