import { reseed } from './helpers'
// 시험 시작 전·후에 시험 데이터를 처음 상태로 되돌린다(워커가 다시 떠도 한 번만 실행됨)
export default async function () {
  reseed()
  return async () => { reseed() }
}
