import request from 'supertest';
import { agent, API, REC_API, asTenant, fx, uuid, REC_URL, expectDateTime, expectErrorBody, expectShareLinkBody } from '../delivery-service/support';

/**
 * 원본: docs/design/sequence/outer/08-추가기록과2번째전달.puml (alt 1 + else 1 = it 2개)
 * - 추가 기록 등록(registerAddition)은 기록 서비스(REC) 소관, 2번째 전달은 전달확인(DLV) 소관임.
 * - 7일 마감은 저장하지 않고 요청마다 서비스 시계로 계산(입주 당일 1일째, 8일째 0시 전까지).
 * - 기록 서비스 → 전달확인 호출은 없음. 2번째 전달은 임차인 앱이 전달확인에 요청함.
 * 섹션 "추가 사진 올리기"는 alt가 없어 it 0개(03 플로우의 사진 올리기와 같음). 섹션 "2번째 전달"은 alt가 없어
 * 별도 it 없이 "마감 전" it의 이어지는 단계로 확인함.
 */
describe('입주 7일 안 추가 기록과 2번째 전달 - 외부 시퀀스', () => {
  const addition = (recordId: string, key: string) =>
    asTenant(request(REC_URL).post(`${REC_API}/records/${recordId}/additions`))
      .set('Idempotency-Key', key)
      .send({ photoNos: [uuid(81)], label: 'MOLD', text: '살아 보니 욕실 환풍기가 돌지 않음' });

  describe('추가 기록 등록(바로 잠금)', () => {
    it('마감이 지났으면 422 ADDITION_PERIOD_ENDED로 거절(수리 요청은 계속 가능하다는 안내는 앱 문구)', async () => {
      const res = await addition(fx.additionExpiredRecordId, uuid(801)).expect(422);
      expectErrorBody(res.body, 'ADDITION_PERIOD_ENDED');
      expect(res.body.message).toContain('기간이 끝났어요');
    });

    it('마감 전이면 201로 "입주 n일째 추가"가 잠기고, 같은 링크로 2번째 메시지 초안을 받아 보냄 기록(SECOND)을 남김', async () => {
      const added = await addition(fx.additionOpenRecordId, uuid(802)).expect(201);
      expect(added.body.dayN).toBeGreaterThanOrEqual(1);
      expect(added.body.dayN).toBeLessThanOrEqual(7);
      expect(added.body.replayed).toBe(false);
      expect(added.body.lockedPhotoNos).toEqual([uuid(81)]);
      expectDateTime(added.body.registeredAt);

      // 2번째 전달: 사용 중 고정 링크를 그대로 쓰고 추가 기록 요약을 채운 초안
      const first = await asTenant(agent().post(`${API}/records/${fx.additionOpenRecordId}/share-link`)).send({ draftKind: 'FIRST' }).expect(200);
      const second = await asTenant(agent().post(`${API}/records/${fx.additionOpenRecordId}/share-link`)).send({ draftKind: 'SECOND' }).expect(200);
      expectShareLinkBody(second.body);
      expect(second.body.linkUrl).toBe(first.body.linkUrl);

      // 앱이 휴대폰 공유하기로 보낸 뒤 "보냈다고 남기기(2번째 전달)"
      const sent = await asTenant(agent().post(`${API}/records/${fx.additionOpenRecordId}/deliveries`))
        .set('Idempotency-Key', uuid(803))
        .send({ channel: 'KAKAOTALK', round: 'SECOND' })
        .expect(201);
      expect(sent.body.round).toBe('SECOND');
      expectDateTime(sent.body.sentAt);
    });
  });
});
