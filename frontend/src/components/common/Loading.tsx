/** 불러오는 중. cover 면 화면 전체를 덮는다("확정하는 중" 같은 느린 처리) */
export default function Loading({ text = '불러오는 중이에요', cover = false }: { text?: string; cover?: boolean }) {
  return (
    <div className={`bj-loading${cover ? ' bj-loading-cover' : ''}`} role="status" aria-live="polite">
      <span className="bj-spin" aria-hidden="true" />
      {text}
    </div>
  )
}
