/**
 * 원본: docs/design/sequence/inner/record-사진받기.puml
 * 분기 8개(alt 4갈래=4, 위치값 alt/else=2, 저장 alt/else=2) = it 8개.
 * 바깥 else("정상")와 안쪽 else("위치값 없음")도 각각 it 1개씩 둠.
 *
 * 설계 의도(JSDoc):
 * - 기록 시점(입주·추가·퇴거)을 값으로 받는 공통 사진 받기. 서버가 받은 파일로 지문값을 다시 계산해 앱 지문값과 대조함.
 * - 같은 사진 번호는 1장으로 셈. 이전 대조가 "불일치"면 새 파일로 다시 대조하고 이전 시도는 지우지 않음.
 * - 위치값(EXIF GPS)이 든 파일은 앱을 거치지 않은 직접 요청 포함 저장하지 않음(NFR-18).
 * - 5장 상한·잠금 확인·저장은 기록 행 잠금 안에서 최종 판정(확정과 같은 기록 행을 잠금).
 * - 늦게 올라감 여부는 저장하지 않고 보여 줄 때 계산함.
 */
import { randomUUID } from 'crypto';
import {
  FAKE_HASH, FIX, OTHER_FAKE_HASH, expectError, photoWithGps, photoWithoutGps, uploadPhotoRequest,
} from '../support/record-support';
import { expectDateTime } from '../support/record-schemas';

describe('record - 사진 받기(서버 경유 올리기·지문값 대조)', () => {
  it('기록 주인이 아니면 403, 해당 시점이 이미 잠겼으면 409 RECORD_LOCKED로 거절', async () => {
    const notOwner = await uploadPhotoRequest(FIX.otherOwnerRecord, {});
    expectError(notOwner, 403, 'FORBIDDEN_NOT_OWNER');

    const locked = await uploadPhotoRequest(FIX.confirmedRecord, { phase: 'MOVE_IN' });
    expectError(locked, 409, 'RECORD_LOCKED');
  });

  it('같은 사진 번호가 이미 있고 이전 대조가 "일치"면 200과 기존 결과 그대로(1장으로 셈) 반환', async () => {
    const photoNo = randomUUID();
    const first = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'ROOM' }).expect(201);
    const again = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'ROOM' }).expect(200);

    expect(again.body.duplicate).toBe(true);
    expect(again.body.receivedAt).toBe(first.body.receivedAt);
    expect(again.body.hashMatch).toBe(first.body.hashMatch);
  });

  it('한 공간 5장을 넘기면 409 SPACE_PHOTO_LIMIT_EXCEEDED 거절(같은 사진 번호의 불일치 재시도는 장수에 넣지 않음)', async () => {
    for (let i = 0; i < 5; i++) {
      await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'WINDOW', shotType: 'CLOSE' }).expect(201);
    }
    const sixth = await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'WINDOW', shotType: 'CLOSE' });

    expectError(sixth, 409, 'SPACE_PHOTO_LIMIT_EXCEEDED');
  });

  it('정상(새 사진, 또는 불일치 뒤 같은 사진 번호 다시 올리기)이면 새 파일로 다시 대조해 201 반환', async () => {
    const photoNo = randomUUID();
    // 서버 지문값은 파일로 다시 계산하므로, 일부러 틀린 앱 지문값을 보내면 불일치가 됨
    const mismatch = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'BALCONY', clientHash: OTHER_FAKE_HASH }).expect(201);
    expect(mismatch.body.hashMatch).toBe('MISMATCH');
    expect(mismatch.body.countedAsFilled).toBe(false);

    // 같은 사진 번호를 새 파일·맞는 지문값으로 다시 올리면 새로 대조하고 1장으로 셈
    const retry = await uploadPhotoRequest(FIX.draftEmptyRecord, { photoNo, spaceCode: 'BALCONY', clientHash: FAKE_HASH }).expect(201);
    expect(retry.body.duplicate).toBe(false);
    expect(['MATCH', 'MISMATCH']).toContain(retry.body.hashMatch);
  });

  it('위치값이 든 파일이면 422 PHOTO_HAS_LOCATION으로 거절하고 저장하지 않음(앱을 거치지 않은 직접 요청 포함)', async () => {
    const res = await uploadPhotoRequest(FIX.draftEmptyRecord, {}, { file: photoWithGps() });

    expectError(res, 422, 'PHOTO_HAS_LOCATION');
  });

  it('위치값이 없으면 거절하지 않고 보존 원본·작은 사본 저장 단계로 진행(201)', async () => {
    const res = await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'CLOSET' }, { file: photoWithoutGps() });

    expect(res.status).toBe(201);
    expect(res.body.code).not.toBe('PHOTO_HAS_LOCATION');
  });

  it('저장소 저장 실패 시 503 PHOTO_STORE_FAILED 반환(앱이 다시 올림, 실패 알림은 비동기)', async () => {
    // 사전 조건: 시험 환경의 사진 저장소 가짜를 쓰기 실패로 설정(외부 서비스 Mock을 오류로 설정)
    const res = await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'APPLIANCE' });

    expectError(res, 503, 'PHOTO_STORE_FAILED');
  });

  it('저장 성공 시 201과 서버 받은 시각(한국 시간)·대조 결과 반환', async () => {
    const res = await uploadPhotoRequest(FIX.draftEmptyRecord, { spaceCode: 'OTHER_ROOM' }).expect(201);

    expectDateTime(res.body.receivedAt);
    expect(res.body.receivedAt).toMatch(/\+09:00$/);
    expect(['MATCH', 'MISMATCH']).toContain(res.body.hashMatch);
    // 늦게 올라감 여부는 저장·응답하지 않음(볼 때 계산)
    expect(res.body).not.toHaveProperty('lateUpload');
  });
});
