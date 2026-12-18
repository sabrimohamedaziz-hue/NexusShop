import Link from "next/link";

export function LegalDocument({
  title,
  description,
  content,
}: {
  title: string;
  description: string;
  content: string;
}) {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <div className="breadcrumbs"><Link href="/">Home</Link><span className="sep">/</span><span>{title}</span></div>
          <h1 style={{ marginTop: 12 }}>{title}</h1>
          <p>{description}</p>
        </div>
      </section>
      <section className="section-sm">
        <div className="container container-narrow">
          <nav className="legal-nav" aria-label="Legal pages">
            <Link href="/terms" className="chip">Terms</Link>
            <Link href="/privacy" className="chip">Privacy</Link>
            <Link href="/refund-policy" className="chip">Refunds</Link>
          </nav>
          <div className="panel panel-pad">
            <div className="notice info" style={{ marginBottom: 24 }}>
              Policies are configurable by the store owner. Complete any bracketed business details before accepting live orders.
            </div>
            <div className="prose">{content}</div>
          </div>
        </div>
      </section>
    </>
  );
}
