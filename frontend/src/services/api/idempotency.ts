/** 사용자 동작 1번에 키 1개. 재시도 때는 같은 값을 다시 쓴다(부록 B-1) */
export function newIdempotencyKey(): string {
  return crypto.randomUUID()
}

export function idempotencyHeader(key: string): Record<string, string> {
  return { 'Idempotency-Key': key }
}
