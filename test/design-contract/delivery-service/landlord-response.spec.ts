import { agent, API, asLandlord, fx, uuid, expectErrorBody, expectResponseLine } from './support';

/**
 * 원본: docs/design/sequence/inner/delivery-응답남기기.puml
 *   섹션 "이의 사진 올리기" alt 1 + else 1, 섹션 "응답 남기기" alt 1 + else 2 → it 5개
 * 규칙: 응답은 전달확인 데이터에만 쌓기만 함(고치기·지우기 없음, 바꾸면 새 줄). 기록 서비스 쪽으로 쓰는 길 없음.
 * 응답이 한 줄이라도 생기면 새 링크 만들기·열람 계정 풀기가 막힘(link-fix.spec.ts). 응답 순간 서버 알림 없음.
 * 검사 순서: 401 → 400 → 404 → 403 → 409 → 422
 */
describe('delivery - 확인·이의 남기기(글·사진 붙이기 포함)', () => {
  describe('이의 사진 올리기(UFR-DLV-070)', () => {
    const upload = (session: string) =>
      asLandlord(agent().post(`${API}/links/${fx.linkToken}/objection-photos`), session)
        .attach('file', Buffer.from('fake-jpeg-bytes'), { filename: 'objection.jpg', contentType: 'image/jpeg' });

    it('링크에 묶인 계정이 아니면 403 NOT_BOUND_ACCOUNT로 거절', async () => {
      const res = await upload(fx.otherLandlordSession).expect(403);
      expectErrorBody(res.body, 'NOT_BOUND_ACCOUNT');
    });

    it('묶인 계정이면 201과 사진 키 반환(기록 사진과 같은 방식, 덮어쓰지 않음)', async () => {
      const a = await upload(fx.landlordSession).expect(201);
      const b = await upload(fx.landlordSession).expect(201);
      expect(typeof a.body.photoKey).toBe('string');
      expect(typeof a.body.uploadedAt).toBe('string');
      // 같은 파일을 다시 올려도 새 키(덮어쓰지 않음)
      expect(b.body.photoKey).not.toBe(a.body.photoKey);
    });
  });

  describe('응답 남기기', () => {
    const respond = (body: object, key: string, session: string = fx.landlordSession) =>
      asLandlord(agent().post(`${API}/links/${fx.linkToken}/responses`), session)
        .set('Idempotency-Key', key)
        .send(body);

    const objection = {
      target: { scope: 'ITEM', section: 'FIRST', spaceCode: 'BATHROOM', photoNo: uuid(11), additionId: null },
      kind: 'OBJECTION',
      text: '욕실 곰팡이는 지난 세입자 퇴거 후 청소한 상태였어요',
      photoKeys: [fx.photoKey],
    };

    it('같은 요청 키 결과가 이미 있으면 200으로 첫 결과 그대로(replayed true), 줄은 1개만 남음', async () => {
      const key = uuid(101);
      const first = await respond(objection, key).expect(201);
      const again = await respond(objection, key).expect(200);
      expect(again.body.replayed).toBe(true);
      expect(again.body.responseId).toBe(first.body.responseId);
    });

    it('로그인 계정이 묶인 계정이 아니거나 검사에 실패하면 거절(403/400)', async () => {
      // 묶인 계정 아님 → 403 NOT_BOUND_ACCOUNT (기록 주인 본인이면 OWNER_PREVIEW_ONLY)
      const notBound = await respond(objection, uuid(102), fx.otherLandlordSession).expect(403);
      expectErrorBody(notBound.body, 'NOT_BOUND_ACCOUNT');

      // 글 301자 → 400 VALIDATION_FAILED
      const tooLong = await respond({ ...objection, text: 'a'.repeat(301) }, uuid(103)).expect(400);
      expectErrorBody(tooLong.body, 'VALIDATION_FAILED');
      expect(Array.isArray(tooLong.body.fieldErrors)).toBe(true);

      // 응답 종류는 ACKNOWLEDGED / OBJECTION 둘뿐 → 그 밖의 값은 400
      const badKind = await respond({ ...objection, kind: 'AGREE' }, uuid(104)).expect(400);
      expectErrorBody(badKind.body, 'VALIDATION_FAILED');
    });

    it('검사를 통과하면 201과 최신 응답 줄 반환, 바꾸면 새 줄이 쌓이고 이전 줄은 남음', async () => {
      const ack = await respond(
        { target: { scope: 'ALL' }, kind: 'ACKNOWLEDGED' },
        uuid(105),
      ).expect(201);
      expectResponseLine(ack.body);
      expect(ack.body.kind).toBe('ACKNOWLEDGED');

      const changed = await respond(objection, uuid(106)).expect(201);
      expectResponseLine(changed.body);
      expect(changed.body.responseId).not.toBe(ack.body.responseId);

      // 조회(열람) 응답의 myResponses에 두 줄 모두 남음(수정·삭제 없음)
      const view = await asLandlord(agent().post(`${API}/links/${fx.linkToken}/views`)).expect(200);
      const ids = view.body.myResponses.map((r: any) => r.responseId);
      expect(ids).toEqual(expect.arrayContaining([ack.body.responseId, changed.body.responseId]));
    });
  });
});
