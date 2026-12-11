/**
 * 원본: docs/design/sequence/inner/record-기록확정.puml
 * 분기 6개(alt/else 3쌍) = it 6개. 바깥 else("처음 요청")와 안쪽 else("검사 통과")도 각각 it 1개씩 둠.
 *
 * 설계 의도(JSDoc):
 * - 입주·퇴거 공통 확정 처리. 기록 시점(phase)을 값으로 받음. 핵심 지표는 입주 처음 확정에서만 셈.
 * - 확정은 링크 만들기를 부르지 않음(전달확인 서비스 호출 없음).
 * - 검사 실패면 아무것도 바꾸지 않음. 동시 확정은 조건부 갱신으로 1건만 성공.
 * - 화면이 다시 보낸 묶음이 아니라 서버에 저장된 초안으로 검사함.
 */
import { FIX, TENANT_TOKEN, bearer, expectError, http, newKey, url } from '../support/record-support';
import { expectDateTime, expectKeys } from '../support/record-schemas';

const confirm = (recordId: string, key: string, body: object = { phase: 'MOVE_IN' }) =>
  http()
    .post(url(`/records/${recordId}/confirm`))
    .set('Authorization', bearer(TENANT_TOKEN))
    .set('Idempotency-Key', key)
    .send(body);

describe('record - 기록 확정·잠금(입주·퇴거 공통)', () => {
  it('같은 요청 키로 다시 확정하면 200과 첫 확정 결과 그대로(replayed true, 확정 1건 유지) 반환', async () => {
    const key = newKey();
    const first = await confirm(FIX.draftReplayRecord, key).expect(200);
    const again = await confirm(FIX.draftReplayRecord, key).expect(200);

    expect(again.body.replayed).toBe(true);
    expect(again.body.confirmedAt).toBe(first.body.confirmedAt);
    expect(again.body.lockedPhotoCount).toBe(first.body.lockedPhotoCount);
  });

  it('처음 요청이면 화면이 보낸 묶음이 아니라 서버에 저장된 초안으로 검사', async () => {
    // 본문에 "다 채웠다"는 값을 억지로 실어 보내도 서버 초안(욕실 빠짐)으로 판정해야 함
    const res = await confirm(FIX.draftIncompleteRecord, newKey(), {
      phase: 'MOVE_IN',
      spaces: [{ spaceCode: 'BATHROOM', filled: true }],
    });

    expectError(res, 422, 'CONFIRM_REQUIREMENTS_UNMET');
  });

  it('검사 실패 시 422 CONFIRM_REQUIREMENTS_UNMET과 다시 올릴 공간을 반환하고 바뀐 것 없음', async () => {
    const res = await confirm(FIX.draftIncompleteRecord, newKey());

    expectError(res, 422, 'CONFIRM_REQUIREMENTS_UNMET');
    expect(Array.isArray(res.body.details.spacesToReupload)).toBe(true);
    expect(res.body.details.spacesToReupload.length).toBeGreaterThan(0);

    // 바뀐 것 없음: 다른 요청 키로 다시 해도 같은 이유로 실패(확정 시각이 생기지 않음)
    const retry = await confirm(FIX.draftIncompleteRecord, newKey());
    expectError(retry, 422, 'CONFIRM_REQUIREMENTS_UNMET');
    // 실패 알림은 비동기이고 응답에 영향 없음
  });

  it('검사 통과 시 한 번에 저장하고 200과 확정 시각·잠근 사진 수 반환', async () => {
    const res = await confirm(FIX.draftReadyRecord, newKey()).expect(200);

    expectKeys(res.body, ['recordId', 'phase', 'confirmedAt', 'firstConfirmation', 'lockedPhotoCount', 'replayed']);
    expectDateTime(res.body.confirmedAt);
    expect(res.body.confirmedAt).toMatch(/\+09:00$/); // 서비스 시계(한국 시간)
    expect(res.body.lockedPhotoCount).toBeGreaterThan(0);
  });

  it('동시 확정에서 진 요청(다른 요청 키)은 첫 확정 결과 그대로 200(확정 1건, 핵심 지표 1건) 반환', async () => {
    const [a, b] = await Promise.all([
      confirm(FIX.draftRaceRecord, newKey()),
      confirm(FIX.draftRaceRecord, newKey()),
    ]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.confirmedAt).toBe(b.body.confirmedAt);
    // 정확히 한 요청만 새로 확정함(핵심 지표 1건)
    expect([a.body.replayed, b.body.replayed].filter((r) => r === false)).toHaveLength(1);
    expect([a.body.firstConfirmation, b.body.firstConfirmation].filter((r) => r === true)).toHaveLength(1);
  });

  it('갱신됨(단독 확정 성공) 시 200과 확정 시각, 앱이 공유 화면으로 이동할 근거 반환', async () => {
    // 다른 시험과 섞이지 않게 분리한 확정 전 기록 하나를 단독으로 확정
    const res = await confirm(FIX.draftUpdateRecord, newKey()).expect(200);

    expect(res.body.replayed).toBe(false);
    expect(res.body.firstConfirmation).toBe(true); // 입주 처음 확정만 핵심 지표로 셈
    expectDateTime(res.body.confirmedAt);
    // 확정은 링크 만들기를 부르지 않으므로 응답에 링크 값이 없음
    expect(res.body).not.toHaveProperty('shareLink');
  });
});
