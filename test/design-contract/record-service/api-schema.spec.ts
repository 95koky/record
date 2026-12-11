/**
 * 원본: docs/design/api/record-service-api.yaml (엔드포인트 18개: 공개 16 + 내부 계약 2)
 * 응답 스키마 assertion 전용 파일. 시퀀스의 alt/else 분기와 무관하므로 verify-structure.sh의 분기 수 계산에서 제외함.
 * describe 이름은 operationId를 그대로 써서 엔드포인트 누락을 스크립트가 찾을 수 있게 함.
 *
 * 내부 계약 2개(readConfirmedRecord, readRecordOwner)는 HTTP가 아니라 함수 호출이므로 기록 읽기 포트 어댑터
 * (support의 recordReadPort)로 응답 모양만 확인함.
 */
import { randomUUID } from 'crypto';
import {
  CONSENT_OK, FIX, KAKAO, TENANT_TOKEN, bearer, expectError, http, kstDate, newKey, recordReadPort, uploadPhotoRequest, url,
} from '../support/record-support';
import {
  HASH_MATCHES, SPACE_CODES, SPACE_STATUSES, expectConfirmedSpaceView, expectDate, expectDateTime, expectEnum, expectKeys,
  expectNullableDateTime, expectPhotoReadUrl, expectSpaceProgress, expectTenantPhotoView, expectUuid,
} from '../support/record-schemas';

const auth = (t: string = TENANT_TOKEN) => ({ Authorization: bearer(t) });

describe('record-service API 응답 스키마', () => {
  describe('loginTenantWithKakao (POST /auth/kakao/app-login)', () => {
    it('200 응답이 TenantLoginResponse와 일치', async () => {
      const res = await http()
        .post(url('/auth/kakao/app-login'))
        .send({ authorizationCode: KAKAO.codeConfirmedMember, redirectUri: KAKAO.redirectUri, consent: CONSENT_OK })
        .expect(200);

      expectKeys(res.body, ['accessToken', 'tokenType', 'expiresIn', 'memberId', 'nextScreen']);
      expect(typeof res.body.accessToken).toBe('string');
      expect(res.body.tokenType).toBe('Bearer');
      expect(typeof res.body.expiresIn).toBe('number');
      expectUuid(res.body.memberId);
      expectEnum(res.body.nextScreen, ['HOUSE_INFO', 'PROGRESS_BOARD', 'RECORD_LIST']);
      if (res.body.draftRecordId !== null && res.body.draftRecordId !== undefined) expectUuid(res.body.draftRecordId);
    });
  });

  describe('handleLandlordKakaoCallback (GET /auth/kakao/web-callback)', () => {
    it('302 응답이 Location(고정 경로 /l/{링크 값})과 Set-Cookie 헤더를 가짐', async () => {
      const link = 'q8ZtM3vR0pLw6YbN2xKc4HsD7fJa9GeU';
      const nonce = 'n0nce5Lk2Pq8Rt1W';
      const res = await http()
        .get(url('/auth/kakao/web-callback'))
        .query({ code: KAKAO.webCodeOk, state: `${link}.${nonce}` })
        .set('Cookie', `bj_oauth_nonce=${nonce}`)
        .redirects(0)
        .expect(302);

      expect(res.headers.location).toMatch(new RegExp(`^/l/${link}\\?login=(ok|fail)$`));
      expect(res.headers['set-cookie']).toBeDefined();
    });
  });

  describe('createRecordWithHouseInfo (POST /records)', () => {
    it('201 응답이 HouseInfoResponse와 일치', async () => {
      const res = await http()
        .post(url('/records'))
        .set(auth())
        .send({ address: '서울시 관악구 봉천로 123', addressDetail: '101동 302호', moveInDate: kstDate(0), moveOutDate: '2028-12-07' })
        .expect(201);

      expectKeys(res.body, ['recordId', 'moveOutAlertDates']);
      expectUuid(res.body.recordId);
      expect(Array.isArray(res.body.moveOutAlertDates)).toBe(true);
      (res.body.moveOutAlertDates as string[]).forEach(expectDate);
    });
  });

  describe('changeMoveOutDate (PATCH /records/{recordId}/move-out-date)', () => {
    it('200 응답이 MoveOutDateResponse와 일치', async () => {
      const res = await http()
        .patch(url(`/records/${FIX.confirmedRecord}/move-out-date`))
        .set(auth())
        .send({ moveOutDate: '2028-12-31' })
        .expect(200);

      expectKeys(res.body, ['recordId', 'moveOutDate', 'moveOutAlertDates']);
      expectUuid(res.body.recordId);
      expectDate(res.body.moveOutDate);
      (res.body.moveOutAlertDates as string[]).forEach(expectDate);
    });
  });

  describe('setSpaceStatus (PUT /records/{recordId}/spaces/{spaceCode}/status)', () => {
    it('200 응답이 SpaceStatusResponse와 일치', async () => {
      const res = await http()
        .put(url(`/records/${FIX.draftIncompleteRecord}/spaces/BALCONY/status`))
        .set(auth())
        .send({ phase: 'MOVE_IN', status: 'NOT_APPLICABLE' })
        .expect(200);

      expectKeys(res.body, ['recordId', 'spaceCode', 'phase', 'status', 'filled']);
      expectUuid(res.body.recordId);
      expectEnum(res.body.spaceCode, SPACE_CODES);
      expectEnum(res.body.phase, ['MOVE_IN', 'MOVE_OUT']);
      expectEnum(res.body.status, SPACE_STATUSES);
      expect(typeof res.body.filled).toBe('boolean');
    });
  });

  describe('uploadPhoto (POST /records/{recordId}/photos)', () => {
    const expectUploadShape = (body: any): void => {
      expectKeys(body, ['photoNo', 'receivedAt', 'hashMatch', 'countedAsFilled', 'duplicate']);
      expectUuid(body.photoNo);
      expectDateTime(body.receivedAt);
      expectEnum(body.hashMatch, HASH_MATCHES);
      expect(typeof body.countedAsFilled).toBe('boolean');
      expect(typeof body.duplicate).toBe('boolean');
    };

    it('201 응답(새로 저장)이 PhotoUploadResponse와 일치', async () => {
      const res = await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'ROOM' }).expect(201);
      expectUploadShape(res.body);
      expect(res.body.duplicate).toBe(false);
    });

    it('200 응답(같은 사진 번호 중복 올리기)이 PhotoUploadResponse와 일치하고 duplicate가 true', async () => {
      const photoNo = randomUUID();
      await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'ROOM' }).expect(201);
      const res = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'ROOM' }).expect(200);
      expectUploadShape(res.body);
      expect(res.body.duplicate).toBe(true);
    });
  });

  describe('saveDefectDetail (PUT /photos/{photoNo}/detail)', () => {
    it('200 응답이 DefectDetailResponse와 일치', async () => {
      const res = await http()
        .put(url(`/photos/${FIX.draftPhotoNo}/detail`))
        .set(auth())
        .send({ label: 'MOLD', text: '세면대 아래 실리콘에 검은 곰팡이' })
        .expect(200);

      expectKeys(res.body, ['photoNo', 'savedAt']);
      expectUuid(res.body.photoNo);
      expectDateTime(res.body.savedAt);
      if (res.body.text !== undefined) expect(typeof res.body.text).toBe('string');
    });
  });

  describe('deleteDraftPhoto (DELETE /photos/{photoNo})', () => {
    it('204 응답은 본문이 없음', async () => {
      const res = await http().delete(url(`/photos/${FIX.draftPhotoNoForDelete}`)).set(auth());

      expect(res.status).toBe(204);
      expect(res.text).toBe('');
    });
  });

  describe('getProgressBoard (GET /records/{recordId}/progress)', () => {
    it('200 응답이 ProgressBoardResponse와 일치(phase 기본 MOVE_IN)', async () => {
      const res = await http().get(url(`/records/${FIX.draftIncompleteRecord}/progress`)).set(auth()).expect(200);

      expectKeys(res.body, ['recordId', 'phase', 'requiredFilledCount', 'requiredTotal', 'missingRequired', 'canConfirm', 'spaces']);
      expectUuid(res.body.recordId);
      expect(res.body.phase).toBe('MOVE_IN');
      expect(typeof res.body.requiredFilledCount).toBe('number');
      expect(typeof res.body.requiredTotal).toBe('number');
      (res.body.missingRequired as string[]).forEach((c) => expectEnum(c, SPACE_CODES));
      expect(typeof res.body.canConfirm).toBe('boolean');
      if (res.body.moveInDayN !== undefined) expect(typeof res.body.moveInDayN).toBe('number');
      (res.body.spaces as any[]).forEach(expectSpaceProgress);
    });
  });

  describe('getFinalCheck (GET /records/{recordId}/final-check)', () => {
    it('200 응답이 FinalCheckResponse와 일치', async () => {
      const res = await http().get(url(`/records/${FIX.draftReadyRecord}/final-check`)).set(auth()).expect(200);

      expectKeys(res.body, ['recordId', 'requiredFilledCount', 'missingRequired', 'photoCount', 'defectCount', 'notApplicableSpaces', 'additionDeadline', 'additionAvailableAfterConfirm', 'canConfirm']);
      expectUuid(res.body.recordId);
      expect(typeof res.body.requiredFilledCount).toBe('number');
      expect(Array.isArray(res.body.missingRequired)).toBe(true);
      expect(typeof res.body.photoCount).toBe('number');
      expect(typeof res.body.defectCount).toBe('number');
      (res.body.notApplicableSpaces as string[]).forEach((c) => expectEnum(c, SPACE_CODES));
      expectDateTime(res.body.additionDeadline);
      expect(typeof res.body.additionAvailableAfterConfirm).toBe('boolean');
      expect(typeof res.body.canConfirm).toBe('boolean');
    });
  });

  describe('confirmRecord (POST /records/{recordId}/confirm)', () => {
    it('200 응답이 ConfirmRecordResponse와 일치', async () => {
      const res = await http()
        .post(url(`/records/${FIX.draftReadyRecord}/confirm`))
        .set(auth())
        .set('Idempotency-Key', newKey())
        .send({ phase: 'MOVE_IN' })
        .expect(200);

      expectKeys(res.body, ['recordId', 'phase', 'confirmedAt', 'firstConfirmation', 'lockedPhotoCount', 'replayed']);
      expectUuid(res.body.recordId);
      expectEnum(res.body.phase, ['MOVE_IN', 'MOVE_OUT']);
      expectDateTime(res.body.confirmedAt);
      expect(typeof res.body.firstConfirmation).toBe('boolean');
      expect(typeof res.body.lockedPhotoCount).toBe('number');
      expect(typeof res.body.replayed).toBe('boolean');
    });
  });

  describe('registerAddition (POST /records/{recordId}/additions)', () => {
    const expectAdditionShape = (body: any): void => {
      expectKeys(body, ['additionId', 'recordId', 'dayN', 'registeredAt', 'lockedPhotoNos', 'replayed']);
      expectUuid(body.additionId);
      expectUuid(body.recordId);
      expect(typeof body.dayN).toBe('number');
      expectDateTime(body.registeredAt);
      (body.lockedPhotoNos as string[]).forEach(expectUuid);
      expect(typeof body.replayed).toBe('boolean');
    };
    const photoNo = process.env.RECORD_TEST_ADDITION_PHOTO_3 || 'ffffffff-ffff-4fff-8fff-ffffffffffff';

    it('201 응답(등록 성공)이 AdditionResponse와 일치', async () => {
      const res = await http()
        .post(url(`/records/${FIX.confirmedRecord}/additions`))
        .set(auth())
        .set('Idempotency-Key', newKey())
        .send({ photoNos: [photoNo], text: '추가 기록' })
        .expect(201);
      expectAdditionShape(res.body);
    });

    it('200 응답(같은 요청 키 첫 결과 그대로)이 AdditionResponse와 일치하고 replayed가 true', async () => {
      const key = newKey();
      const body = { photoNos: [photoNo], text: '추가 기록' };
      await http().post(url(`/records/${FIX.confirmedRecord}/additions`)).set(auth()).set('Idempotency-Key', key).send(body);
      const res = await http().post(url(`/records/${FIX.confirmedRecord}/additions`)).set(auth()).set('Idempotency-Key', key).send(body).expect(200);
      expectAdditionShape(res.body);
      expect(res.body.replayed).toBe(true);
    });
  });

  describe('getMyRecords (GET /me/records)', () => {
    it('200 응답이 MyRecordsResponse와 일치', async () => {
      const res = await http().get(url('/me/records')).set(auth()).expect(200);

      expectKeys(res.body, ['records']);
      for (const r of res.body.records as any[]) {
        expectKeys(r, ['recordId', 'address', 'addressDetail', 'moveInDate', 'spaces']);
        expectUuid(r.recordId);
        expect(typeof r.address).toBe('string');
        expect(typeof r.addressDetail).toBe('string');
        expectDate(r.moveInDate);
        expectNullableDateTime(r.moveInConfirmedAt);
        expectNullableDateTime(r.moveOutConfirmedAt);
        if (r.additionOpen !== undefined) expect(typeof r.additionOpen).toBe('boolean');
        if (r.additionDeadline !== undefined) expectDateTime(r.additionDeadline);
        (r.spaces as any[]).forEach(expectSpaceProgress);
      }
    });
  });

  describe('issueOriginalReadUrl (GET /photos/{photoNo}/original-url)', () => {
    it('200 응답이 PhotoReadUrl과 일치', async () => {
      const res = await http().get(url(`/photos/${FIX.draftPhotoNo}/original-url`)).set(auth()).expect(200);

      expectPhotoReadUrl(res.body);
    });
  });

  describe('getMoveInOutComparison (GET /records/{recordId}/comparison)', () => {
    it('200 응답이 ComparisonResponse와 일치', async () => {
      const res = await http().get(url(`/records/${FIX.moveOutConfirmedRecord}/comparison`)).set(auth()).expect(200);

      expectKeys(res.body, ['recordId', 'pairs', 'additions']);
      expectUuid(res.body.recordId);
      for (const pair of res.body.pairs as any[]) {
        expectKeys(pair, ['spaceCode', 'shotType']);
        expectEnum(pair.spaceCode, SPACE_CODES);
        if (pair.moveIn) expectTenantPhotoView(pair.moveIn);
        if (pair.moveOut) expectTenantPhotoView(pair.moveOut);
        if (pair.noMoveInRecord !== undefined) expect(typeof pair.noMoveInRecord).toBe('boolean');
      }
      (res.body.additions as any[]).forEach(expectTenantPhotoView);
    });
  });

  describe('checkHealth (GET /health)', () => {
    it('200 응답이 HealthResponse와 일치(로그인 검사 없음)', async () => {
      const res = await http().get(url('/health')).expect(200);

      expectKeys(res.body, ['status', 'checks', 'checkedAt']);
      expectEnum(res.body.status, ['UP', 'DOWN']);
      expectKeys(res.body.checks, ['database', 'photoStore']);
      expectEnum(res.body.checks.database, ['UP', 'DOWN']);
      expectEnum(res.body.checks.photoStore, ['UP', 'DOWN']);
      expectDateTime(res.body.checkedAt);
    });
  });

  describe('readConfirmedRecord (내부 계약: GET /internal/record-read/records/{recordId}/confirmed)', () => {
    it('200 응답이 ConfirmedRecordView와 일치(SUMMARY는 사진 저장 키 없음, FULL은 키 포함 가능)', async () => {
      const port = recordReadPort();

      const summary = await port.readConfirmedRecord(FIX.confirmedRecord, 'SUMMARY');
      expect(summary.status).toBe(200);
      expectKeys(summary.body, ['recordId', 'ownerMemberId', 'address', 'addressDetail', 'moveInDate', 'moveInConfirmedAt', 'spaces', 'additions']);
      expectUuid(summary.body.recordId);
      expectUuid(summary.body.ownerMemberId);
      expectDate(summary.body.moveInDate);
      expectDateTime(summary.body.moveInConfirmedAt);
      (summary.body.spaces as any[]).forEach(expectConfirmedSpaceView);
      for (const s of summary.body.spaces as any[]) for (const p of s.photos as any[]) {
        expect(p.originalKey ?? null).toBeNull();
        expect(p.thumbnailKey ?? null).toBeNull();
      }
      for (const a of summary.body.additions as any[]) {
        expectKeys(a, ['additionId', 'dayN', 'registeredAt', 'spaces']);
        expectUuid(a.additionId);
        expectDateTime(a.registeredAt);
        (a.spaces as any[]).forEach(expectConfirmedSpaceView);
      }

      const full = await port.readConfirmedRecord(FIX.confirmedRecord, 'FULL');
      expect(full.status).toBe(200);
      (full.body.spaces as any[]).forEach(expectConfirmedSpaceView);
    });
  });

  describe('readRecordOwner (내부 계약: GET /internal/record-read/records/{recordId}/owner)', () => {
    it('200 응답이 RecordOwnerView와 일치(주인 계정 번호·입주 확정 여부만, 기록 내용 없음)', async () => {
      const res = await recordReadPort().readRecordOwner(FIX.confirmedRecord);

      expect(res.status).toBe(200);
      expectKeys(res.body, ['recordId', 'ownerMemberId', 'moveInConfirmed']);
      expectUuid(res.body.recordId);
      expectUuid(res.body.ownerMemberId);
      expect(typeof res.body.moveInConfirmed).toBe('boolean');
      expect(res.body).not.toHaveProperty('spaces');
    });
  });

  describe('ErrorResponse 공통 모양', () => {
    it('401·403·404 응답이 code·message·traceId를 가짐', async () => {
      expectError(await http().get(url('/me/records')), 401, 'UNAUTHENTICATED');
      expectError(await http().get(url(`/records/${FIX.otherOwnerRecord}/progress`)).set(auth()), 403, 'FORBIDDEN_NOT_OWNER');
      expectError(await http().get(url(`/records/${FIX.unknownRecord}/progress`)).set(auth()), 404, 'RESOURCE_NOT_FOUND');
    });
  });
});
