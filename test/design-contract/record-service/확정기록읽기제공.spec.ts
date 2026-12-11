/**
 * 원본: docs/design/sequence/inner/record-확정기록읽기제공.puml
 * 분기 2개(alt 1 + else 1) = it 2개.
 *
 * 이 파일은 HTTP 계약이 아니라 서비스 간 내부 계약(기록 읽기 포트)임. 전달확인 서비스가 기록에 닿는 유일한 길이며
 * MVP는 같은 프로세스 안 함수 호출임. support의 recordReadPort()를 구현 때 실제 포트 함수 호출로 바꿔 끼움(반환 모양 유지).
 *
 * 설계 의도(JSDoc): 읽기만 있고 쓰기 길은 없음. 확정된 기록만 내놓고 초안은 내놓지 않음.
 * 전달확인용 모양으로 번역하며 "늦게 올라감" 표시·초안·휴대폰 촬영 시각·내부 칸은 빼고 넘김.
 */
import { FIX, recordReadPort } from '../support/record-support';
import { expectConfirmedSpaceView, expectDate, expectDateTime, expectKeys, expectUuid } from '../support/record-schemas';

describe('record - 확정 기록 읽기 제공(기록 읽기 포트 구현)', () => {
  it('기록이 없거나 확정 전이면 404 RECORD_NOT_CONFIRMED(없음)로 응답해 전달확인이 처리하게 함', async () => {
    const port = recordReadPort();

    const unknown = await port.readConfirmedRecord(FIX.unknownRecord, 'SUMMARY');
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('RECORD_NOT_CONFIRMED');

    const draft = await port.readConfirmedRecord(FIX.draftReadyRecord, 'FULL');
    expect(draft.status).toBe(404);
    expect(draft.body.code).toBe('RECORD_NOT_CONFIRMED');
  });

  it('확정 기록이 있으면 전달확인용 모양(주인 계정 번호 포함, 늦게 올라감 표시 없음)으로 번역해 반환', async () => {
    const port = recordReadPort();
    const res = await port.readConfirmedRecord(FIX.confirmedRecord, 'FULL');

    expect(res.status).toBe(200);
    expectKeys(res.body, ['recordId', 'ownerMemberId', 'address', 'addressDetail', 'moveInDate', 'moveInConfirmedAt', 'spaces', 'additions']);
    expectUuid(res.body.ownerMemberId);
    expectDate(res.body.moveInDate);
    expectDateTime(res.body.moveInConfirmedAt);
    (res.body.spaces as any[]).forEach(expectConfirmedSpaceView);
    for (const space of res.body.spaces as any[]) {
      for (const photo of space.photos as any[]) {
        expect(photo).not.toHaveProperty('lateUpload'); // 임대인 쪽으로 넘기지 않음
        expect(photo).not.toHaveProperty('capturedAt'); // 휴대폰 촬영 시각도 넘기지 않음
      }
    }
  });
});
