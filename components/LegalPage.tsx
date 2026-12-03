import { LEGAL } from "@/content/site";

export function LegalPage({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <>
      <section className="page-head">
        <div className="container">
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p className="dim">Última atualização: {LEGAL.atualizadoEm}</p>
        </div>
      </section>
      <section className="section-tight">
        <div className="container">
          <article className="prose legal card">{children}</article>
        </div>
      </section>
    </>
  );
}
