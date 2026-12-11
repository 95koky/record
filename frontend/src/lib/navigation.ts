/** 카카오 같은 다른 사이트로 같은 창에서 이동한다. 시험에서 바꿔 끼울 수 있게 한 곳에 모아 둔다 */
export const externalNavigation = {
  go(url: string) {
    window.location.assign(url)
  },
}
