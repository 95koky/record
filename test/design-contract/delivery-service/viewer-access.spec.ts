import { agent, API, asLandlord, asTenant, fx, expectErrorBody, expectLandlordRecordView } from './support';

/**
 * 원본: docs/design/sequence/inner/delivery-열람기록과계정묶기.puml (alt 1 + else 3 = it 4개)
 * 규칙: 계정 번호는 요청에 싣지 않고 로그인 정보에서 꺼냄. 기록 주인 본인 열람은 세지 않음.
 * 동시에 두 계정이 처음 열면 묶기 조건부 갱신으로 1개만 묶이고 나중 계정은 "다른 계정" 경로로 처리함.
 */
describe('delivery - 임대인 열람 기록과 링크 계정 묶기(본인 미리 보기 포함)', () => {
  const view = (token: string, session?: string) =>
    asLandlord(agent().post(`${API}/links/${token}/views`), session);

  it('링크 폐기 또는 기록 없음이면 404 LINK_UNAVAILABLE(기록 내용 없음)', async () => {
    const res = await view(fx.revokedLinkToken).expect(404);
    expectErrorBody(res.body, 'LINK_UNAVAILABLE');
    expect(res.body).not.toHaveProperty('address');
    expect(res.body).not.toHaveProperty('firstRecord');
  });

  it('요청 계정이 기록 주인이면 본인 미리 보기(OWNER_PREVIEW), 열람 0건, 묶지 않음, 응답 버튼 비활성', async () => {
    const countOf = async () =>
      (await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-status`)).expect(200)).body.viewCount as number;
    const before = await countOf();

    // 기록 주인의 로그인 정보(임차인 계정이 웹 쿠키로 들어온 경우)
    const res = await view(fx.linkToken, process.env.TEST_OWNER_SESSION || 'fake-owner-session-0001').expect(200);
    expectLandlordRecordView(res.body, 'OWNER_PREVIEW');
    expect(res.body.respondEnabled).toBe(false);

    // 열람으로 세지 않음: 열람 횟수가 늘지 않음
    expect(await countOf()).toBe(before);
  });

  it('이미 다른 계정에 묶인 링크면 403 LINK_BOUND_TO_OTHER_ACCOUNT, 기록 내용 없이 시도 시각만 남김', async () => {
    const res = await view(fx.linkToken, fx.otherLandlordSession).expect(403);
    expectErrorBody(res.body, 'LINK_BOUND_TO_OTHER_ACCOUNT');
    expect(res.body.message).toContain('다른 계정');
    expect(res.body).not.toHaveProperty('address');

    // 임차인 상태 조회에 다른 계정 시도 시각이 쌓임
    const status = await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-status`)).expect(200);
    expect(status.body.otherAccountAttempts.length).toBeGreaterThanOrEqual(1);
  });

  it('묶인 계정이 없거나 같은 계정이면 200, 확정 기록과 사진 읽기 주소, 열람 횟수 증가', async () => {
    const res = await view(fx.linkToken, fx.landlordSession).expect(200);
    expectLandlordRecordView(res.body, 'LANDLORD');
    // 처음 기록·추가 기록 칸 나눔, "늦게 올라감" 표시 없음(expectLandlordRecordView가 확인)
    // 같은 계정이 다시 열어도 200 (최근 열람 시각·횟수 갱신)
    await view(fx.linkToken, fx.landlordSession).expect(200);

    const status = await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-status`)).expect(200);
    expect(status.body.viewCount).toBeGreaterThanOrEqual(2);
    expect(status.body.firstViewedAt).not.toBeNull();
  });
});
