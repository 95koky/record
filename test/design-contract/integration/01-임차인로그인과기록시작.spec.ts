/**
 * 원본: docs/design/sequence/outer/01-임차인로그인과기록시작.puml
 * 분기 7개(alt 2쌍 + 중첩 alt 3갈래) = it 7개. 앱 화면 처리는 서버가 내려주는 값(다음 화면 종류 등)으로 확인함.
 *
 * 설계 의도(JSDoc):
 * - 로그인 없이 집 정보·촬영 화면으로 가는 길이 없음(UFR-REC-040). 서버도 로그인 없는 요청은 공통 검사 계층에서 거절함.
 * - 서버는 카카오에서 계정 구분 번호 1개만 받음(이름·전화번호 받지 않음).
 * - 사전 조건: 신원 제공자 가짜가 KAKAO의 코드들을 신규·초안·확정 회원으로 알려 줌.
 */
import { CONSENT_OK, KAKAO, bearer, expectError, http, url } from '../support/record-support';
import { expectEnum, expectKeys, expectSpaceProgress, expectUuid } from '../support/record-schemas';

const login = (code: string, consent: object = CONSENT_OK) =>
  http().post(url('/auth/kakao/app-login')).send({ authorizationCode: code, redirectUri: KAKAO.redirectUri, consent });

describe('임차인 로그인과 기록 시작 - 외부 시퀀스', () => {
  describe('첫 실행: 로그인 전 안내', () => {
    it('만 14세 미만 또는 동의 거부 시 로그인 정보를 만들지 않고 400 반환(UNDER_AGE_14 / CONSENT_REQUIRED)', async () => {
      const under14 = await login(KAKAO.codeNewMember, { ...CONSENT_OK, over14Confirmed: false });
      expectError(under14, 400, 'UNDER_AGE_14');
      expect(under14.body).not.toHaveProperty('accessToken');

      const noConsent = await login(KAKAO.codeNewMember, { ...CONSENT_OK, privacyAgreed: false });
      expectError(noConsent, 400, 'CONSENT_REQUIRED');
    });

    describe('동의 완료', () => {
      it('동의 완료 시 카카오 로그인 연결로 진행해 로그인 정보를 발급하고 그 정보로 보호된 요청이 열림', async () => {
        const res = await login(KAKAO.codeConfirmedMember).expect(200);
        expect(typeof res.body.accessToken).toBe('string');

        // 로그인 정보 없이는 거절(UFR-REC-040), 있으면 통과
        expectError(await http().get(url('/me/records')), 401, 'UNAUTHENTICATED');
        await http().get(url('/me/records')).set('Authorization', bearer(res.body.accessToken)).expect(200);
      });

      describe('카카오 로그인(앱 연결)', () => {
        it('카카오 확인 성공 시 200과 로그인 정보·회원 번호·다음 화면 종류 반환', async () => {
          const res = await login(KAKAO.codeConfirmedMember).expect(200);

          expectKeys(res.body, ['accessToken', 'tokenType', 'expiresIn', 'memberId', 'nextScreen']);
          expectUuid(res.body.memberId);
          expectEnum(res.body.nextScreen, ['HOUSE_INFO', 'PROGRESS_BOARD', 'RECORD_LIST']);
        });

        describe('로그인 성공 뒤 다음 화면', () => {
          it('처음 사용이면 집 정보 입력 화면(HOUSE_INFO)', async () => {
            const res = await login(KAKAO.codeNewMember).expect(200);
            expect(res.body.nextScreen).toBe('HOUSE_INFO');
          });

          it('확정 전 초안이 있으면 진행판(PROGRESS_BOARD)과 초안 기록 번호를 주고 진행판을 이어서 불러옴', async () => {
            const res = await login(KAKAO.codeDraftMember).expect(200);
            expect(res.body.nextScreen).toBe('PROGRESS_BOARD');
            expectUuid(res.body.draftRecordId);

            const board = await http()
              .get(url(`/records/${res.body.draftRecordId}/progress`))
              .set('Authorization', bearer(res.body.accessToken))
              .expect(200);
            (board.body.spaces as any[]).forEach(expectSpaceProgress); // 올라간 사진 키(읽기 주소) 목록 포함
          });

          it('확정 기록이 있으면 기록 모아 보기(RECORD_LIST)로 가고 모아 보기를 불러옴', async () => {
            const res = await login(KAKAO.codeConfirmedMember).expect(200);
            expect(res.body.nextScreen).toBe('RECORD_LIST');

            const list = await http().get(url('/me/records')).set('Authorization', bearer(res.body.accessToken)).expect(200);
            expect(list.body.records.length).toBeGreaterThan(0);
          });
        });
      });
    });
  });

  describe('카카오 로그인 실패', () => {
    it('취소·카카오 응답 오류·시간 초과 시 401 KAKAO_AUTH_FAILED("로그인해야 기록을 시작할 수 있어요")', async () => {
      const res = await login(KAKAO.codeInvalid);

      expectError(res, 401, 'KAKAO_AUTH_FAILED');
      expect(res.body.message).toBe('로그인해야 기록을 시작할 수 있어요');
    });
  });
});
