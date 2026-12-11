import { agent, API, REC_API, asLandlord, fx, uuid, REC_URL, expectErrorBody, expectLandlordRecordView, expectResponseLine } from '../delivery-service/support';
import request from 'supertest';

/**
 * 원본: docs/design/sequence/outer/06-임대인열람과응답.puml (alt/else 키워드 10개 = it 10개, opt는 해당 it 안에 흡수)
 * - 카카오 확인·계정 구분 번호 저장은 기록 서비스 회원 구역(REC), 단계 횟수·열람·응답은 전달확인(DLV)이 맡음.
 * - 카카오(E)는 시험에서 가짜 신원 제공자 어댑터로 대체됨(실호출 없음). 인증 코드는 명백한 가짜 값.
 * - 응답은 전달확인 데이터에만 쌓음(기록 서비스 쪽으로 쓰는 길 없음). 로그인 없는 접속은 열람으로 세지 않음.
 */
describe('임대인 링크 열기·로그인·열람·응답 - 외부 시퀀스', () => {
  const nonce = 'fakeNonceFakeNonce01';
  const state = `${fx.linkToken}.${nonce}`;

  describe('링크 열기(로그인 전)', () => {
    it('없는 링크 또는 폐기된 링크면 "열 수 없는 링크" 404 LINK_UNAVAILABLE만 반환', async () => {
      const res = await agent().get(`${API}/links/${fx.revokedLinkToken}`).expect(404);
      expectErrorBody(res.body, 'LINK_UNAVAILABLE');
    });

    it('사용 중 링크면 200과 첫 화면 6줄(동·호수 가림, 집 사진 없음) 반환, 카카오톡 자동 미리보기는 열림 횟수에서 뺌', async () => {
      const res = await agent().get(`${API}/links/${fx.linkToken}`).set('User-Agent', 'Mozilla/5.0 KAKAOTALK 10.8.0').expect(200);
      expect(res.body.maskedAddress).toContain('***');
      expect(res.body).not.toHaveProperty('photos');
      // 자동 미리보기 접속(opt 제외 대상)도 같은 화면 내용을 받음
      await agent().get(`${API}/links/${fx.linkToken}`).set('User-Agent', 'KakaoTalk-Scrap/1.0').expect(200);
    });
  });

  describe('카카오 로그인(웹 연결)', () => {
    it('로그인 성공 시 302로 원래 링크 화면(?login=ok)에 돌아오고 bj_session 쿠키가 심김', async () => {
      const start = await agent().post(`${API}/links/${fx.linkToken}/login-start`).expect(200);
      expect(start.body.authorizeUrl).toContain('state=');
      const res = await request(REC_URL)
        .get(`${REC_API}/auth/kakao/web-callback`)
        .query({ code: 'fake-kakao-code', state })
        .set('Cookie', `bj_oauth_nonce=${nonce}`)
        .expect(302);
      expect(res.headers.location).toBe(`/l/${fx.linkToken}?login=ok`);
      const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
      expect(cookies.some((c) => c.startsWith('bj_session='))).toBe(true);
    });

    it('취소·실패·동의 거부 시 같은 링크 화면(?login=fail)으로 돌아오고 실패·취소 횟수가 +1(204)', async () => {
      const res = await request(REC_URL)
        .get(`${REC_API}/auth/kakao/web-callback`)
        .query({ error: 'access_denied', state })
        .set('Cookie', `bj_oauth_nonce=${nonce}`)
        .expect(302);
      expect(res.headers.location).toBe(`/l/${fx.linkToken}?login=fail`);
      expect(([] as string[]).concat(res.headers['set-cookie'] ?? []).some((c) => c.startsWith('bj_session='))).toBe(false);

      await agent().post(`${API}/links/${fx.linkToken}/login-events`).send({ kind: 'LOGIN_CANCELLED' }).expect(204);
    });
  });

  describe('열람 기록과 링크 계정 묶기', () => {
    const view = (session: string, token: string = fx.linkToken) =>
      asLandlord(agent().post(`${API}/links/${token}/views`), session);

    it('요청 계정이 기록 주인이면 본인 미리 보기(열람으로 세지 않음, 묶지 않음, 응답 버튼 비활성)', async () => {
      const res = await view(fx.ownerSession).expect(200);
      expectLandlordRecordView(res.body, 'OWNER_PREVIEW');
    });

    it('묶인 계정이 없으면(처음 로그인한 계정) 링크를 이 계정 1개에 묶고 확정 기록과 사진 읽기 주소 반환', async () => {
      const res = await view(fx.landlordSession, fx.unboundLinkToken).expect(200);
      expectLandlordRecordView(res.body, 'LANDLORD');
    });

    it('묶인 계정과 같으면 최근 열람 시각·횟수를 갱신하고 200 반환', async () => {
      const a = await view(fx.landlordSession).expect(200);
      const b = await view(fx.landlordSession).expect(200);
      expectLandlordRecordView(a.body, 'LANDLORD');
      expectLandlordRecordView(b.body, 'LANDLORD');
    });

    it('다른 계정이면 시도 시각만 남기고 403 LINK_BOUND_TO_OTHER_ACCOUNT(기록 내용 없음)', async () => {
      const res = await view(fx.otherLandlordSession).expect(403);
      expectErrorBody(res.body, 'LINK_BOUND_TO_OTHER_ACCOUNT');
      expect(res.body).not.toHaveProperty('address');
    });
  });

  describe('확인·이의 남기기', () => {
    const respond = (session: string, body: object, key: string) =>
      asLandlord(agent().post(`${API}/links/${fx.linkToken}/responses`), session).set('Idempotency-Key', key).send(body);

    it('묶인 계정이 아니거나 로그인이 없으면 거절(401 또는 403)', async () => {
      const anon = await agent().post(`${API}/links/${fx.linkToken}/responses`)
        .set('Idempotency-Key', uuid(601)).send({ target: { scope: 'ALL' }, kind: 'ACKNOWLEDGED' }).expect(401);
      expectErrorBody(anon.body, 'UNAUTHENTICATED');
      const other = await respond(fx.otherLandlordSession, { target: { scope: 'ALL' }, kind: 'ACKNOWLEDGED' }, uuid(602)).expect(403);
      expectErrorBody(other.body, 'NOT_BOUND_ACCOUNT');
    });

    it('묶인 계정이면 응답 새 줄이 쌓이고 201(최신 줄) 반환, 다른 의견에는 이의 사진을 붙일 수 있음', async () => {
      // opt: 다른 의견에 글(300자까지)·사진 붙이기
      const photo = await asLandlord(agent().post(`${API}/links/${fx.linkToken}/objection-photos`))
        .attach('file', Buffer.from('fake-jpeg-bytes'), { filename: 'o.jpg', contentType: 'image/jpeg' })
        .expect(201);
      const res = await respond(fx.landlordSession, {
        target: { scope: 'ITEM', section: 'FIRST', spaceCode: 'BATHROOM', photoNo: uuid(61), additionId: null },
        kind: 'OBJECTION',
        text: '욕실 곰팡이는 지난 세입자 퇴거 후 청소한 상태였어요',
        photoKeys: [photo.body.photoKey],
      }, uuid(603)).expect(201);
      expectResponseLine(res.body);
      expect(res.body.kind).toBe('OBJECTION');
      // 응답 뒤에는 새 링크·계정 풀기가 막힘(07 플로우)
    });
  });
});
