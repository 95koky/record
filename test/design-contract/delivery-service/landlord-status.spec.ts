import { agent, API, asTenant, fx, expectErrorBody, expectDateTime, expectPhotoReadUrl } from './support';

/**
 * 원본: docs/design/sequence/inner/delivery-임대인상태조회.puml (alt 1 + else 1 = it 2개, opt 1은 else 안에 흡수)
 * 규칙: 6단계·응답 없음은 저장하지 않고 볼 때 서비스 시계로 계산(P5).
 * - 열람이 있으면 "보냈어요"가 없어도 열람 상태 먼저. 문구는 계정 기준(사람 단정 없음).
 * - 응답 없음을 동의로 표시하지 않음. 응답 없음 경계는 첫 열람일 1일째, 6일째 0시부터.
 * - 확인 알림 예약·취소는 앱 안 처리(서버 호출 없음).
 */
describe('delivery - 임대인 상태 조회(6단계 볼 때 계산)', () => {
  const STAGES = ['NOT_SENT', 'SENT_NOT_VIEWED', 'VIEWED_AWAITING', 'VIEWED_NO_RESPONSE', 'ACKNOWLEDGED', 'OBJECTED'];

  it('기록 주인이 아니면 403 FORBIDDEN_NOT_OWNER 반환', async () => {
    const res = await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-status`), fx.otherTenantToken).expect(403);
    expectErrorBody(res.body, 'FORBIDDEN_NOT_OWNER');
  });

  it('기록 주인이면 200과 상태 단계·열람 시각·응답 내용·다른 계정 시도·링크 고치기 가능 여부 반환', async () => {
    const res = await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-status`)).expect(200);

    expect(STAGES).toContain(res.body.stage);
    expect(typeof res.body.viewCount).toBe('number');
    expect(Array.isArray(res.body.responses)).toBe(true);
    expect(Array.isArray(res.body.otherAccountAttempts)).toBe(true);
    expect(typeof res.body.canFixLink).toBe('boolean');
    // 응답 전만 링크 고치기 가능
    expect(res.body.canFixLink).toBe(res.body.responses.length === 0);
    // VIEWED_AWAITING이면 열람 n일째(첫 열람일 1일째)
    if (res.body.stage === 'VIEWED_AWAITING') expect(res.body.stageDayN).toBeGreaterThanOrEqual(1);
    // 응답 없음은 동의로 표시하지 않음, 문구는 계정 기준
    if (res.body.stage === 'VIEWED_NO_RESPONSE') expect(res.body.statusText).not.toMatch(/동의/);
    if (res.body.statusText) expect(res.body.statusText).not.toMatch(/집주인이 (확인|동의)/);
    for (const t of res.body.otherAccountAttempts) expectDateTime(t);

    // opt: 이의 사진이 있으면 짧은 기한 읽기 주소로 내려줌
    for (const line of res.body.responses) {
      for (const p of line.photos ?? []) expectPhotoReadUrl(p);
    }
  });
});
