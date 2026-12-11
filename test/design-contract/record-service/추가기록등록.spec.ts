/**
 * 원본: docs/design/sequence/inner/record-추가기록등록.puml
 * 분기 4개(alt 1 + else 3) = it 4개.
 *
 * 설계 의도(JSDoc):
 * - 처음 확정 기록은 그대로 두고 덧붙이기만 함. 핵심 지표는 다시 세지 않음.
 * - 마감은 저장하지 않고 서비스 시계로 계산함(입주 당일 1일째, 8일째 0시 전까지). 7일은 서비스 규칙이며 법정 기한이 아님.
 * - 같은 사진 번호가 아직 등록 안 된 경우에만 저장함(동시 요청은 1건만 성공).
 * - 추가 사진 받기는 사진받기 시퀀스(기록 시점=ADDITION)를 씀. 사전 조건: 해당 사진은 먼저 올려 둠.
 */
import { FIX, TENANT_TOKEN, bearer, expectError, http, newKey, url } from '../support/record-support';
import { expectDateTime, expectUuid } from '../support/record-schemas';

const ADDITION_PHOTO = process.env.RECORD_TEST_ADDITION_PHOTO || 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const register = (recordId: string, key: string, body: object = { photoNos: [ADDITION_PHOTO], label: 'MOLD', text: '살아 보니 욕실 환풍기가 돌지 않음' }) =>
  http()
    .post(url(`/records/${recordId}/additions`))
    .set('Authorization', bearer(TENANT_TOKEN))
    .set('Idempotency-Key', key)
    .send(body);

describe('record - 입주 7일 안 추가 기록 등록', () => {
  it('같은 요청 키 결과가 있으면 200과 첫 결과 그대로(replayed true) 반환', async () => {
    const key = newKey();
    const first = await register(FIX.confirmedRecord, key).expect(201);
    const again = await register(FIX.confirmedRecord, key).expect(200);

    expect(again.body.replayed).toBe(true);
    expect(again.body.additionId).toBe(first.body.additionId);
  });

  it('마감이 지나면 422 ADDITION_PERIOD_ENDED("추가 기록 기간이 끝났어요") 거절', async () => {
    const res = await register(FIX.confirmedExpiredRecord, newKey());

    expectError(res, 422, 'ADDITION_PERIOD_ENDED');
    expect(res.body.message).toBe('추가 기록 기간이 끝났어요');
  });

  it('기록 주인이 아니거나 입주 기록 미확정 등 다른 검사 실패 시 거절(403 또는 409 RECORD_NOT_CONFIRMED)', async () => {
    const notOwner = await register(FIX.otherOwnerRecord, newKey());
    expectError(notOwner, 403, 'FORBIDDEN_NOT_OWNER');

    const notConfirmed = await register(FIX.draftEmptyRecord, newKey());
    expectError(notConfirmed, 409, 'RECORD_NOT_CONFIRMED');
  });

  it('통과 시 201과 "입주 n일째 추가"·추가한 날짜·잠근 사진 번호 반환(처음 확정은 그대로)', async () => {
    const photoNo = process.env.RECORD_TEST_ADDITION_PHOTO_2 || 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const res = await register(FIX.confirmedRecord, newKey(), { photoNos: [photoNo], text: '추가 기록' }).expect(201);

    expectUuid(res.body.additionId);
    expect(res.body.dayN).toBeGreaterThanOrEqual(1);
    expect(res.body.dayN).toBeLessThanOrEqual(7);
    expectDateTime(res.body.registeredAt);
    expect(res.body.lockedPhotoNos).toContain(photoNo);
    expect(res.body.replayed).toBe(false);
  });
});
