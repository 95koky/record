/** 같은 blob 으로 SHA-256 을 계산해 16진수 64자로 돌려준다(부록 B-2의 4단계) */
export async function sha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
