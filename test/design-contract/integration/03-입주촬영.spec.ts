/**
 * 원본: docs/design/sequence/outer/03-입주촬영.puml
 * 분기 5개(alt 3갈래=3, 지문값 alt/else=2) = it 5개. opt 5개는 it을 따로 두지 않고 관련 분기 it 안에서 확인함.
 *   - opt 전파 약해 올리지 못함 -> "중복 올리기" it
 *   - opt 서버 저장 실패 -> "정상" it
 *   - opt 그래도 불일치 -> "지문값 불일치" it
 *   - opt 해당 없음 저장, opt 사진 지우기 -> "지문값 일치" it(촬영 뒤 이어지는 공간 작업)
 * 체크리스트 열기·진행판 구간은 분기가 없어 it을 두지 않음(진행판 스키마는 api-schema.spec.ts가 확인함).
 *
 * 설계 의도(JSDoc):
 * - 사진 올리기는 서버 경유. 읽기는 짧은 기한 읽기 주소로 앱이 직접 읽음.
 * - 서버는 같은 사진 번호를 1장으로 셈. 늦게 올라감 여부는 저장하지 않음.
 * - 해당 없음은 사진 없이 공간 상태만 저장(주방 없는 집이 확정되려면 필요).
 */
import { randomUUID } from 'crypto';
import {
  FAKE_HASH, FAKE_PHOTO, FIX, OTHER_FAKE_HASH, TENANT_TOKEN, bearer, expectError, http, uploadPhotoRequest, url,
} from '../support/record-support';
import { expectEnum, expectSpaceProgress } from '../support/record-schemas';

const progress = (recordId: string) =>
  http().get(url(`/records/${recordId}/progress`)).set('Authorization', bearer(TENANT_TOKEN));

describe('입주 촬영(체크리스트·사진 올리기·상세 기록·진행판) - 외부 시퀀스', () => {
  describe('사진 촬영·올리기', () => {
    it('거절 조건(로그인 없음·사진 아닌 파일·한 공간 5장 초과·확정된 기록) 시 이유와 함께 거절', async () => {
      const noLogin = await uploadPhotoRequest(FIX.draftEmptyRecord, {}, { token: null });
      expectError(noLogin, 401, 'UNAUTHENTICATED');

      const notPhoto = await uploadPhotoRequest(FIX.draftEmptyRecord, {}, { file: Buffer.from('plain text'), fileName: 'a.txt', contentType: 'text/plain' });
      expectError(notPhoto, 415, 'UNSUPPORTED_FILE_TYPE');

      for (let i = 0; i < 5; i++) await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'KITCHEN' }).expect(201);
      const sixth = await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'KITCHEN' });
      expectError(sixth, 409, 'SPACE_PHOTO_LIMIT_EXCEEDED');

      const locked = await uploadPhotoRequest(FIX.confirmedRecord, {});
      expectError(locked, 409, 'RECORD_LOCKED');
    });

    it('같은 사진 번호가 이미 저장되고 대조 "일치"(중복 올리기)면 200으로 기존 결과 그대로(1장으로 셈) 응답', async () => {
      const photoNo = randomUUID();
      const first = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'ENTRANCE' }).expect(201);
      const dup = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'ENTRANCE' }).expect(200);

      expect(dup.body.duplicate).toBe(true);
      expect(dup.body.receivedAt).toBe(first.body.receivedAt);

      // opt 전파가 약해 올리지 못함: 연결 회복 뒤 앱이 같은 사진 번호로 다시 올려도 1장으로만 셈
      // (늦게 올라감 여부는 저장·응답하지 않고 보여 줄 때 계산함)
      const lateRetry = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'ENTRANCE' }).expect(200);
      expect(lateRetry.body.duplicate).toBe(true);
      expect(lateRetry.body).not.toHaveProperty('lateUpload');
    });

    describe('정상(새 사진 또는 불일치 뒤 다시 올리기)', () => {
      it('정상이면 보존 원본·작은 사본을 따로 저장하고 201로 받은 시각·대조 결과 응답', async () => {
        const res = await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'BATHROOM' }).expect(201);

        expect(typeof res.body.receivedAt).toBe('string');
        expectEnum(res.body.hashMatch, ['MATCH', 'MISMATCH']);
        expect(typeof res.body.countedAsFilled).toBe('boolean');

        // opt 서버 저장 실패: 저장소 저장 실패 시 503(실패 알림은 비동기라 응답에 영향 없음)
        // 사전 조건: 이 부분은 시험 환경의 사진 저장소 가짜를 쓰기 실패로 바꾼 뒤에 확인함
        const failed = await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'APPLIANCE' }, { file: FAKE_PHOTO });
        expectError(failed, 503, 'PHOTO_STORE_FAILED');
      });

      describe('지문값 대조', () => {
        it('지문값 불일치 시 201과 MISMATCH를 받고 같은 사진 번호로 다시 올리면 새로 대조하며, 그래도 불일치면 채운 사진으로 세지 않음', async () => {
          const photoNo = randomUUID();
          const first = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'ROOM', clientHash: OTHER_FAKE_HASH }).expect(201);
          expect(first.body.hashMatch).toBe('MISMATCH');
          expect(first.body.countedAsFilled).toBe(false);

          const retry = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'ROOM', clientHash: FAKE_HASH }).expect(201);
          expect(retry.body.photoNo).toBe(photoNo);
          expectEnum(retry.body.hashMatch, ['MATCH', 'MISMATCH']);

          // opt 그래도 불일치: 앱은 "이 사진을 다시 찍어 주세요"를 보임(앱 처리). 서버는 채운 사진으로 세지 않음
          const stillBad = randomUUID();
          const before = await progress(FIX.draftEmptyRecord).expect(200);
          await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo: stillBad, spaceCode: 'CLOSET', clientHash: OTHER_FAKE_HASH }).expect(201);
          const again = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo: stillBad, spaceCode: 'CLOSET', clientHash: OTHER_FAKE_HASH }).expect(201);
          expect(again.body.countedAsFilled).toBe(false);
          const after = await progress(FIX.draftEmptyRecord).expect(200);
          expect(after.body.requiredFilledCount).toBe(before.body.requiredFilledCount);
          (after.body.spaces as any[]).forEach(expectSpaceProgress);
        });

        it('지문값 일치 시 채운 사진으로 세고 상세 기록 저장으로 이어지며, 해당 없음 저장과 확정 전 지우기도 가능', async () => {
          const res = await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'ROOM' }).expect(201);
          expect(res.body.hashMatch).toBe('MATCH');
          expect(res.body.countedAsFilled).toBe(true);

          const detail = await http()
            .put(url(`/photos/${res.body.photoNo}/detail`))
            .set('Authorization', bearer(TENANT_TOKEN))
            .send({ label: 'SCRATCH', text: '벽지 긁힘' })
            .expect(200);
          expect(detail.body.label).toBe('SCRATCH');

          // opt 해당 없음 저장(사진 없이 공간 상태만): 같은 상태를 다시 저장해도 그대로 응답
          const putNa = () =>
            http()
              .put(url(`/records/${FIX.draftIncompleteRecord}/spaces/BALCONY/status`))
              .set('Authorization', bearer(TENANT_TOKEN))
              .send({ phase: 'MOVE_IN', status: 'NOT_APPLICABLE' });
          const na = await putNa().expect(200);
          expect(na.body.status).toBe('NOT_APPLICABLE');
          expect(na.body.filled).toBe(true);
          await putNa().expect(200);

          // opt 확정 전 지우고 다시 찍기: 204이고 진행판 숫자에서 빠짐
          const del = await http().delete(url(`/photos/${FIX.draftPhotoNoForDelete}`)).set('Authorization', bearer(TENANT_TOKEN));
          expect(del.status).toBe(204);
          const board = await progress(FIX.draftReadyRecord).expect(200);
          const allPhotoNos = (board.body.spaces as any[]).flatMap((s) => s.photos.map((p: any) => p.photoNo));
          expect(allPhotoNos).not.toContain(FIX.draftPhotoNoForDelete);
        });
      });
    });
  });
});
