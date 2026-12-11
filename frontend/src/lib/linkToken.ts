/**
 * 링크 값은 열람 권한과 같은 비밀이다(NFR-10). 로그·분석 도구·토스트·창 제목에 넣지 않는다.
 * 화면 안에서는 주소의 경로 값으로만 다루고, 전송은 서비스 계층이 맡는다.
 */
export const LINK_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/

export function isWellFormedLinkToken(value: string | undefined): value is string {
  return typeof value === 'string' && LINK_TOKEN_PATTERN.test(value)
}
