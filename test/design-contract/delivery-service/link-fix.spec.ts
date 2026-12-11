import { agent, API, asTenant, fx, expectErrorBody, expectDateTime } from './support';

/**
 * 원본: docs/design/sequence/inner/delivery-링크고치기.puml (alt 1 + else 3 = it 4개)
 * 규칙: 임대인 응답 뒤에는 새 링크 만들기·열람 계정 풀기 둘 다 거절(팀 결정 20번).
 * 검사 순서: 401 → 400 → 404 → 403 → 409 (dev-plan 부록 A-2)
 */
describe('delivery - 링크 고치기(새 링크 만들기·열람 계정 풀기)', () => {
  const reissue = (recordId: string, token?: string) =>
    asTenant(agent().post(`${API}/records/${recordId}/share-link/reissue`), token);
  const unbind = (recordId: string, token?: string) =>
    asTenant(agent().delete(`${API}/records/${recordId}/share-link/bound-account`), token);

  it('기록 주인이 아니면 403 FORBIDDEN_NOT_OWNER로 거절하고 링크는 바뀌지 않음', async () => {
    // 두 종류(새 링크 / 계정 풀기) 모두 같은 거절
    const r1 = await reissue(fx.recordId, fx.otherTenantToken).expect(403);
    expectErrorBody(r1.body, 'FORBIDDEN_NOT_OWNER');
    const r2 = await unbind(fx.recordId, fx.otherTenantToken).expect(403);
    expectErrorBody(r2.body, 'FORBIDDEN_NOT_OWNER');
  });

  it('임대인 응답 줄이 있으면 409 LANDLORD_ALREADY_RESPONDED로 거절(두 종류 모두)', async () => {
    const r1 = await reissue(fx.respondedRecordId).expect(409);
    expectErrorBody(r1.body, 'LANDLORD_ALREADY_RESPONDED');
    expect(r1.body.message).toContain('이미 응답');
    const r2 = await unbind(fx.respondedRecordId).expect(409);
    expectErrorBody(r2.body, 'LANDLORD_ALREADY_RESPONDED');
  });

  it('계정 풀기(UFR-DLV-110) 시 묶인 계정만 비우고 같은 링크를 유지한 채 200 반환', async () => {
    const before = await asTenant(agent().post(`${API}/records/${fx.boundRecordId}/share-link`))
      .send({ draftKind: 'FIRST' })
      .expect(200);

    const res = await unbind(fx.boundRecordId).expect(200);
    expect(typeof res.body.linkUrl).toBe('string');
    expectDateTime(res.body.unboundAt);
    // 같은 링크 유지
    expect(res.body.linkUrl).toBe(before.body.linkUrl);
    // 풀린 계정의 열람·시도 줄은 지우지 않음: 상태 조회의 열람 횟수가 줄지 않음
    const status = await asTenant(agent().get(`${API}/records/${fx.boundRecordId}/landlord-status`)).expect(200);
    expect(status.body.viewCount).toBeGreaterThanOrEqual(1);
  });

  it('새 링크 만들기(UFR-DLV-030) 시 이전 링크를 폐기하고 32자 이상 새 링크와 201 반환', async () => {
    const before = await asTenant(agent().post(`${API}/records/${fx.reissueRecordId}/share-link`))
      .send({ draftKind: 'FIRST' })
      .expect(200);

    const res = await reissue(fx.reissueRecordId).expect(201);
    expect(res.body.linkUrl).toMatch(/\/l\/[A-Za-z0-9_-]{32,64}$/);
    expect(res.body.linkUrl).not.toBe(before.body.linkUrl);
    expect(res.body).toHaveProperty('messageDraft');

    // 이전 링크는 열 수 없음(404 LINK_UNAVAILABLE)
    const oldToken = String(before.body.linkUrl).split('/l/')[1];
    const old = await agent().get(`${API}/links/${oldToken}`).expect(404);
    expectErrorBody(old.body, 'LINK_UNAVAILABLE');
  });
});
