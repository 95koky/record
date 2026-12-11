import { describe, expect, it } from 'vitest'
import { buildKakaoAuthorizeUrl, nextScreenPath, parseKakaoCallback } from '../kakao'

describe('카카오 인가 주소', () => {
  it('앱 키·돌아올 주소·state 를 넣고 비밀 키는 넣지 않는다', () => {
    const url = new URL(buildKakaoAuthorizeUrl({ clientId: 'app-key', redirectUri: 'https://a.example/cb' }, 'st1'))
    expect(url.origin + url.pathname).toBe('https://kauth.kakao.com/oauth/authorize')
    expect(url.searchParams.get('client_id')).toBe('app-key')
    expect(url.searchParams.get('redirect_uri')).toBe('https://a.example/cb')
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('state')).toBe('st1')
    expect(url.searchParams.has('client_secret')).toBe(false)
  })
})

describe('딥링크 읽기', () => {
  it('state 가 같으면 인가 코드를 받는다', () => {
    expect(parseKakaoCallback('bangjeung://login?code=abc&state=s1', 's1')).toEqual({ kind: 'code', code: 'abc' })
  })
  it('state 가 다르거나 없으면 거절', () => {
    expect(parseKakaoCallback('bangjeung://login?code=abc&state=zzz', 's1')).toEqual({
      kind: 'failed',
      reason: 'state_mismatch',
    })
    expect(parseKakaoCallback('bangjeung://login?code=abc', null)).toEqual({ kind: 'failed', reason: 'state_mismatch' })
  })
  it('사용자가 취소하면 실패', () => {
    expect(parseKakaoCallback('bangjeung://login?error=access_denied&state=s1', 's1')).toEqual({
      kind: 'failed',
      reason: 'cancelled',
    })
  })
  it('로그인과 상관없는 딥링크는 무시', () => {
    expect(parseKakaoCallback('bangjeung://other', 's1')).toEqual({ kind: 'ignored' })
    expect(parseKakaoCallback('not a url', 's1')).toEqual({ kind: 'ignored' })
  })
})

describe('nextScreen 이동(N-03)', () => {
  it('세 갈래로 나뉜다', () => {
    expect(nextScreenPath('HOUSE_INFO')).toBe('/house')
    expect(nextScreenPath('PROGRESS_BOARD')).toBe('/record')
    expect(nextScreenPath('RECORD_LIST')).toBe('/archive')
  })
})
