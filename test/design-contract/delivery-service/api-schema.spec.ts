import {
  agent, API, asLandlord, asTenant, fx, uuid,
  expectDateTime, expectErrorBody, expectLandlordRecordView, expectPhotoReadUrl, expectResponseLine, expectShareLinkBody,
} from './support';

/**
 * 원본: docs/design/api/delivery-service-api.yaml (엔드포인트 12개)
 * 시퀀스 분기 수 계산에서 제외하는 응답 스키마 확인용 파일임.
 * 각 엔드포인트의 성공 응답 모양과 명세에 적힌 대표 오류 응답(ErrorResponse)을 확인함.
 */
describe('delivery-service API 응답 스키마', () => {
  describe('POST /records/{recordId}/share-link (getOrCreateShareLink)', () => {
    it('200 ShareLinkResponse: linkUrl, linkCreatedAt, messageDraft{text, defectCount, omittedDefectCount}', async () => {
      const res = await asTenant(agent().post(`${API}/records/${fx.recordId}/share-link`)).send({ draftKind: 'FIRST' }).expect(200);
      expectShareLinkBody(res.body);
    });
    it('400 draftKind 누락 시 VALIDATION_FAILED, 401 로그인 없음 시 UNAUTHENTICATED', async () => {
      const bad = await asTenant(agent().post(`${API}/records/${fx.recordId}/share-link`)).send({}).expect(400);
      expectErrorBody(bad.body, 'VALIDATION_FAILED');
      const anon = await agent().post(`${API}/records/${fx.recordId}/share-link`).send({ draftKind: 'FIRST' }).expect(401);
      expectErrorBody(anon.body, 'UNAUTHENTICATED');
    });
  });

  describe('POST /records/{recordId}/deliveries (recordDelivery)', () => {
    it('201 DeliveryResponse: deliveryId, channel, round, sentAt, replayed(boolean)', async () => {
      const res = await asTenant(agent().post(`${API}/records/${fx.recordId}/deliveries`))
        .set('Idempotency-Key', uuid(301))
        .send({ channel: 'SMS', round: 'FIRST' })
        .expect(201);
      expect(typeof res.body.deliveryId).toBe('string');
      expect(['KAKAOTALK', 'SMS', 'OTHER']).toContain(res.body.channel);
      expect(['FIRST', 'SECOND']).toContain(res.body.round);
      expectDateTime(res.body.sentAt);
      expect(typeof res.body.replayed).toBe('boolean');
    });
    it('400 요청 키 없음 또는 잘못된 수단 시 VALIDATION_FAILED/IDEMPOTENCY_KEY_REQUIRED', async () => {
      const res = await asTenant(agent().post(`${API}/records/${fx.recordId}/deliveries`)).send({ channel: 'FAX', round: 'FIRST' }).expect(400);
      expect(['VALIDATION_FAILED', 'IDEMPOTENCY_KEY_REQUIRED']).toContain(res.body.code);
    });
  });

  describe('POST /records/{recordId}/share-link/reissue (reissueShareLink)', () => {
    it('201 ShareLinkResponse(새 링크와 메시지 초안)', async () => {
      const res = await asTenant(agent().post(`${API}/records/${fx.reissueRecordId}/share-link/reissue`)).expect(201);
      expectShareLinkBody(res.body);
    });
    it('409 응답 뒤에는 LANDLORD_ALREADY_RESPONDED ErrorResponse', async () => {
      const res = await asTenant(agent().post(`${API}/records/${fx.respondedRecordId}/share-link/reissue`)).expect(409);
      expectErrorBody(res.body, 'LANDLORD_ALREADY_RESPONDED');
    });
  });

  describe('DELETE /records/{recordId}/share-link/bound-account (unbindLinkViewer)', () => {
    it('200 UnbindResponse: linkUrl(uri), unboundAt(date-time)', async () => {
      const res = await asTenant(agent().delete(`${API}/records/${fx.boundRecordId}/share-link/bound-account`)).expect(200);
      expect(typeof res.body.linkUrl).toBe('string');
      expectDateTime(res.body.unboundAt);
    });
    it('409 응답 뒤에는 LANDLORD_ALREADY_RESPONDED ErrorResponse', async () => {
      const res = await asTenant(agent().delete(`${API}/records/${fx.respondedRecordId}/share-link/bound-account`)).expect(409);
      expectErrorBody(res.body, 'LANDLORD_ALREADY_RESPONDED');
    });
  });

  describe('GET /records/{recordId}/landlord-status (getLandlordStatus)', () => {
    it('200 LandlordStatusResponse: recordId, stage, viewCount, responses[], otherAccountAttempts[], canFixLink', async () => {
      const res = await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-status`)).expect(200);
      expect(res.body.recordId).toBe(fx.recordId);
      expect(['NOT_SENT', 'SENT_NOT_VIEWED', 'VIEWED_AWAITING', 'VIEWED_NO_RESPONSE', 'ACKNOWLEDGED', 'OBJECTED']).toContain(res.body.stage);
      expect(typeof res.body.viewCount).toBe('number');
      expect(Array.isArray(res.body.responses)).toBe(true);
      res.body.responses.forEach(expectResponseLine);
      expect(Array.isArray(res.body.otherAccountAttempts)).toBe(true);
      expect(typeof res.body.canFixLink).toBe('boolean');
      for (const k of ['lastSentAt', 'firstViewedAt', 'lastViewedAt']) {
        if (res.body[k] !== null && res.body[k] !== undefined) expectDateTime(res.body[k]);
      }
    });
    it('404 없는 기록 시 RESOURCE_NOT_FOUND ErrorResponse', async () => {
      const res = await asTenant(agent().get(`${API}/records/${uuid(999)}/landlord-status`)).expect(404);
      expectErrorBody(res.body, 'RESOURCE_NOT_FOUND');
    });
  });

  describe('GET /records/{recordId}/landlord-preview (getOwnerPreview)', () => {
    it('200 LandlordRecordView(mode=OWNER_PREVIEW, respondEnabled=false)', async () => {
      const res = await asTenant(agent().get(`${API}/records/${fx.recordId}/landlord-preview`)).expect(200);
      expectLandlordRecordView(res.body, 'OWNER_PREVIEW');
    });
    it('409 확정 전 시 RECORD_NOT_CONFIRMED ErrorResponse', async () => {
      const res = await asTenant(agent().get(`${API}/records/${fx.unconfirmedRecordId}/landlord-preview`)).expect(409);
      expectErrorBody(res.body, 'RECORD_NOT_CONFIRMED');
    });
  });

  describe('GET /links/{linkToken} (openShareLink)', () => {
    it('200 LinkLandingResponse: 6개 문자열 칸', async () => {
      const res = await agent().get(`${API}/links/${fx.linkToken}`).expect(200);
      for (const k of ['senderLabel', 'maskedAddress', 'meaningNotice', 'bindingNotice', 'landlordNotice', 'loginGuide']) {
        expect(typeof res.body[k]).toBe('string');
      }
    });
    it('404 LINK_UNAVAILABLE ErrorResponse', async () => {
      const res = await agent().get(`${API}/links/${fx.unknownLinkToken}`).expect(404);
      expectErrorBody(res.body, 'LINK_UNAVAILABLE');
    });
  });

  describe('POST /links/{linkToken}/login-start (startLandlordLogin)', () => {
    it('200 LoginStartResponse: authorizeUrl과 bj_oauth_nonce 쿠키, state에 링크 값 포함', async () => {
      const res = await agent().post(`${API}/links/${fx.linkToken}/login-start`).expect(200);
      expect(typeof res.body.authorizeUrl).toBe('string');
      expect(decodeURIComponent(res.body.authorizeUrl)).toContain(`state=${fx.linkToken}.`);
      const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
      expect(cookies.some((c) => c.startsWith('bj_oauth_nonce='))).toBe(true);
    });
    it('404 LINK_UNAVAILABLE ErrorResponse', async () => {
      const res = await agent().post(`${API}/links/${fx.unknownLinkToken}/login-start`).expect(404);
      expectErrorBody(res.body, 'LINK_UNAVAILABLE');
    });
  });

  describe('POST /links/{linkToken}/login-events (recordLoginEvent)', () => {
    it('204 본문 없음(LOGIN_FAILED, LOGIN_CANCELLED, PHONE_LOGIN_CLICKED)', async () => {
      for (const kind of ['LOGIN_FAILED', 'LOGIN_CANCELLED', 'PHONE_LOGIN_CLICKED']) {
        const res = await agent().post(`${API}/links/${fx.linkToken}/login-events`).send({ kind }).expect(204);
        expect(res.text ?? '').toBe('');
      }
    });
    it('400 알 수 없는 kind 시 VALIDATION_FAILED, 404 LINK_UNAVAILABLE', async () => {
      const bad = await agent().post(`${API}/links/${fx.linkToken}/login-events`).send({ kind: 'LOGIN_OK' }).expect(400);
      expectErrorBody(bad.body, 'VALIDATION_FAILED');
      const gone = await agent().post(`${API}/links/${fx.unknownLinkToken}/login-events`).send({ kind: 'LOGIN_FAILED' }).expect(404);
      expectErrorBody(gone.body, 'LINK_UNAVAILABLE');
    });
  });

  describe('POST /links/{linkToken}/views (viewSharedRecord)', () => {
    it('200 LandlordRecordView(mode=LANDLORD)와 사진 읽기 주소(url, expiresAt)', async () => {
      const res = await asLandlord(agent().post(`${API}/links/${fx.linkToken}/views`)).expect(200);
      expectLandlordRecordView(res.body, 'LANDLORD');
      for (const space of res.body.firstRecord) {
        for (const p of space.photos) expectPhotoReadUrl(p.thumbnail);
      }
    });
    it('401 로그인 없음 UNAUTHENTICATED, 403 LINK_BOUND_TO_OTHER_ACCOUNT, 404 LINK_UNAVAILABLE', async () => {
      const anon = await agent().post(`${API}/links/${fx.linkToken}/views`).expect(401);
      expectErrorBody(anon.body, 'UNAUTHENTICATED');
      const other = await asLandlord(agent().post(`${API}/links/${fx.linkToken}/views`), fx.otherLandlordSession).expect(403);
      expectErrorBody(other.body, 'LINK_BOUND_TO_OTHER_ACCOUNT');
      const gone = await asLandlord(agent().post(`${API}/links/${fx.unknownLinkToken}/views`)).expect(404);
      expectErrorBody(gone.body, 'LINK_UNAVAILABLE');
    });
  });

  describe('POST /links/{linkToken}/objection-photos (uploadObjectionPhoto)', () => {
    it('201 ObjectionPhotoUploadResponse: photoKey, uploadedAt', async () => {
      const res = await asLandlord(agent().post(`${API}/links/${fx.linkToken}/objection-photos`))
        .attach('file', Buffer.from('fake-jpeg-bytes'), { filename: 'a.jpg', contentType: 'image/jpeg' })
        .expect(201);
      expect(typeof res.body.photoKey).toBe('string');
      expectDateTime(res.body.uploadedAt);
    });
    it('415 사진이 아닌 파일 시 UNSUPPORTED_FILE_TYPE ErrorResponse', async () => {
      const res = await asLandlord(agent().post(`${API}/links/${fx.linkToken}/objection-photos`))
        .attach('file', Buffer.from('not-a-photo'), { filename: 'a.txt', contentType: 'text/plain' })
        .expect(415);
      expectErrorBody(res.body, 'UNSUPPORTED_FILE_TYPE');
    });
  });

  describe('POST /links/{linkToken}/responses (submitLandlordResponse)', () => {
    it('201 LandlordResponseLine: responseId, kind, target, respondedAt, replayed(선택)', async () => {
      const res = await asLandlord(agent().post(`${API}/links/${fx.linkToken}/responses`))
        .set('Idempotency-Key', uuid(401))
        .send({ target: { scope: 'ALL' }, kind: 'ACKNOWLEDGED' })
        .expect(201);
      expectResponseLine(res.body);
      if (res.body.replayed !== undefined) expect(typeof res.body.replayed).toBe('boolean');
    });
    it('422 같은 요청 키에 다른 본문 시 IDEMPOTENCY_KEY_REUSED ErrorResponse', async () => {
      const key = uuid(402);
      await asLandlord(agent().post(`${API}/links/${fx.linkToken}/responses`)).set('Idempotency-Key', key)
        .send({ target: { scope: 'ALL' }, kind: 'ACKNOWLEDGED' }).expect(201);
      const res = await asLandlord(agent().post(`${API}/links/${fx.linkToken}/responses`)).set('Idempotency-Key', key)
        .send({ target: { scope: 'ALL' }, kind: 'OBJECTION', text: '다른 내용' }).expect(422);
      expectErrorBody(res.body, 'IDEMPOTENCY_KEY_REUSED');
    });
  });
});
