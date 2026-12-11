/**
 * 원본: docs/design/sequence/inner/record-임대인로그인연결.puml
 * 분기 2개(alt 1 + else 1) = it 2개.
 *
 * 설계 의도(JSDoc):
 * - 카카오 확인과 계정 번호 저장만 이 서비스가 맡음. 단계별 횟수·돌아올 주소 정하기는 전달확인 서비스 몫.
 * - 계정 종류(임대인·임차인)를 고정하지 않음. 이동 주소는 서버가 고정 경로 `/l/{링크 값}`에 결과 값만 붙여 만듦.
 * - 사전 조건: 시험 환경의 신원 제공자 가짜가 `webCodeOk` 코드를 성공으로 알려 줌.
 */
import { KAKAO, http, url } from '../support/record-support';

const LINK_VALUE = 'q8ZtM3vR0pLw6YbN2xKc4HsD7fJa9GeU'; // 32자, 정해진 모양(^[A-Za-z0-9_-]{32,64}$)
const NONCE = 'n0nce5Lk2Pq8Rt1W';
const STATE = `${LINK_VALUE}.${NONCE}`;

describe('record - 임대인 로그인 연결(웹 연결)', () => {
  it('취소·실패·동의 거부 시 로그인 정보 없이 링크 화면으로 302 이동(login=fail)', async () => {
    const res = await http()
      .get(url('/auth/kakao/web-callback'))
      .query({ error: 'access_denied', state: STATE })
      .set('Cookie', `bj_oauth_nonce=${NONCE}`)
      .redirects(0);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`/l/${LINK_VALUE}?login=fail`);
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    expect(cookies.some((c) => c.startsWith('bj_session='))).toBe(false);
  });

  it('성공 시 회원을 찾거나 만들고 bj_session 쿠키를 심은 뒤 링크 화면으로 302 이동(login=ok)', async () => {
    const res = await http()
      .get(url('/auth/kakao/web-callback'))
      .query({ code: KAKAO.webCodeOk, state: STATE })
      .set('Cookie', `bj_oauth_nonce=${NONCE}`)
      .redirects(0);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`/l/${LINK_VALUE}?login=ok`);
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    const session = cookies.find((c) => c.startsWith('bj_session='));
    expect(session).toBeDefined();
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Lax/i);
    expect(session).toMatch(/Path=\/api/);
  });
});
