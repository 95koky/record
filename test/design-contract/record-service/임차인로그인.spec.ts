/**
 * 원본: docs/design/sequence/inner/record-임차인로그인.puml
 * 분기 2개(alt 1 + else 1) = it 2개. opt("처음 로그인")는 it을 따로 두지 않고 "확인 성공" it 안에서 확인함.
 *
 * 설계 의도(JSDoc):
 * - 앱이 카카오 웹 로그인을 마치고 딥링크로 받은 인가 코드(1회용)를 서버가 카카오 토큰으로 교환함(비밀 키는 서버만).
 * - 이름·전화번호는 받지도 넘기지도 않음. 카카오 토큰은 저장하지 않음.
 * - 동의 내역·만 14세 이상 확인 누락은 요청 값 검사에서 거절함(분기 아님, integration/01에서 확인).
 * - 사전 조건: 신원 제공자 가짜가 KAKAO의 코드들을 각각 신규·초안·확정 회원으로 알려 줌.
 */
import { CONSENT_OK, KAKAO, expectError, http, url } from '../support/record-support';
import { expectEnum, expectKeys, expectUuid } from '../support/record-schemas';

const login = (authorizationCode: string) =>
  http().post(url('/auth/kakao/app-login')).send({
    authorizationCode,
    redirectUri: KAKAO.redirectUri,
    consent: CONSENT_OK,
  });

describe('record - 임차인 로그인(앱 연결, 인가 코드 교환)', () => {
  it('인가 코드가 틀렸거나 이미 쓰였거나 기한 지남(확인 실패) 시 401 KAKAO_AUTH_FAILED 반환', async () => {
    const res = await login(KAKAO.codeInvalid);

    expectError(res, 401, 'KAKAO_AUTH_FAILED');
    expect(res.body.message).toBe('로그인해야 기록을 시작할 수 있어요');
    expect(res.body).not.toHaveProperty('accessToken'); // 로그인 정보를 만들지 않음
  });

  it('확인 성공 시 200과 로그인 정보·회원 번호·다음 화면 종류 반환', async () => {
    const res = await login(KAKAO.codeConfirmedMember).expect(200);

    expectKeys(res.body, ['accessToken', 'tokenType', 'expiresIn', 'memberId', 'nextScreen']);
    expect(res.body.tokenType).toBe('Bearer');
    expectUuid(res.body.memberId);
    expectEnum(res.body.nextScreen, ['HOUSE_INFO', 'PROGRESS_BOARD', 'RECORD_LIST']);

    // opt 처음 로그인: 회원이 없으면 새로 만들고 다음 화면은 집 정보 입력(HOUSE_INFO), 초안 없음
    const first = await login(KAKAO.codeNewMember).expect(200);
    expect(first.body.nextScreen).toBe('HOUSE_INFO');
    expect(first.body.draftRecordId ?? null).toBeNull();
  });
});
