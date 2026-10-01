export default function SectionPage({ title, description, detail }) {
  return (
    <div className="page">
      <header className="page-header">
        <p className="page-kicker">Agent workspace</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </header>
      <section className="empty-panel" aria-labelledby="section-empty-heading">
        <span className="empty-icon" aria-hidden="true">◇</span>
        <h2 id="section-empty-heading">Nothing to manage yet</h2>
        <p>{detail}</p>
      </section>
    </div>
  )
}
