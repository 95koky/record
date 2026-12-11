/**
 * 원본: docs/design/sequence/inner/record-진행판과최종확인조회.puml
 * 분기 2개(alt 1 + else 1) = it 2개. 진행판(getProgressBoard)·최종확인(getFinalCheck) 두 화면이 같은 분기를 씀.
 *
 * 설계 의도(JSDoc): 지문값 불일치·지운 사진은 빼고 셈. 덧붙이기 마지막 날·입주 n일째는 저장하지 않고 서비스 시계로 계산함.
 */
import { FIX, TENANT_TOKEN, bearer, expectError, http, url } from '../support/record-support';
import { expectDateTime, expectKeys, expectSpaceProgress } from '../support/record-schemas';

const get = (path: string) => http().get(url(path)).set('Authorization', bearer(TENANT_TOKEN));

describe('record - 진행판·최종확인 조회', () => {
  it('기록 주인이 아니면 403 FORBIDDEN_NOT_OWNER 거절(진행판·최종확인 모두)', async () => {
    expectError(await get(`/records/${FIX.otherOwnerRecord}/progress`), 403, 'FORBIDDEN_NOT_OWNER');
    expectError(await get(`/records/${FIX.otherOwnerRecord}/final-check`), 403, 'FORBIDDEN_NOT_OWNER');
  });

  it('기록 주인이면 200과 진행 숫자·빠진 필수 공간·확정 버튼 활성 여부·작은 사본 읽기 주소 반환', async () => {
    const progress = await get(`/records/${FIX.draftIncompleteRecord}/progress`).expect(200);
    expectKeys(progress.body, ['recordId', 'phase', 'requiredFilledCount', 'requiredTotal', 'missingRequired', 'canConfirm', 'spaces']);
    expect(progress.body.requiredTotal).toBe(4);
    expect(progress.body.missingRequired.length).toBeGreaterThan(0);
    expect(progress.body.canConfirm).toBe(false); // 필수 공간이 빠지면 확정 버튼 비활성
    (progress.body.spaces as any[]).forEach(expectSpaceProgress);

    const finalCheck = await get(`/records/${FIX.draftReadyRecord}/final-check`).expect(200);
    expectKeys(finalCheck.body, ['requiredFilledCount', 'missingRequired', 'photoCount', 'defectCount', 'notApplicableSpaces', 'additionDeadline', 'additionAvailableAfterConfirm', 'canConfirm']);
    expectDateTime(finalCheck.body.additionDeadline);
  });
});
