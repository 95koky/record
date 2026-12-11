export default function NotFound() {
  return (
    <main className="screen" aria-labelledby="nf-title">
      <header className="screen-head">
        <h1 id="nf-title" className="screen-title">
          페이지를 찾을 수 없어요
        </h1>
      </header>
      <section className="screen-body">
        <p>주소를 다시 확인해 주세요.</p>
      </section>
    </main>
  )
}
