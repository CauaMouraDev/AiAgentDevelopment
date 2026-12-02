import type { Metadata } from "next";
import { Markdown } from "@/components/Markdown";
import { NewsletterForm } from "@/components/NewsletterForm";
import { fmtDateTime } from "@/lib/format";
import { getDailyNewsletter, type Newsletter } from "@/lib/newsletter";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const metadata: Metadata = {
  title: "Monixing Daily - newsletter diária",
  description: "Juros, bolsa, FIIs, cripto e um conceito financeiro por dia.",
};

export default async function NewsletterPage() {
  let edition: Newsletter | null = null;
  try {
    edition = await getDailyNewsletter();
  } catch (err) {
    console.error("Newsletter unavailable", err);
  }

  return (
    <>
      <section className="page-head">
        <div className="container center">
          <span className="eyebrow">Newsletter diária</span>
          <h1>Monixing Daily</h1>
          <p className="lead" style={{ marginBottom: 24 }}>
            Todo dia útil: juros, bolsa, FIIs, cripto e um conceito financeiro explicado. Escrita pelo FinAgent AI com dados
            oficiais e notícias com fonte, e revisada pelas regras da Monixing.
          </p>
          <NewsletterForm />
        </div>
      </section>
      <section className="section-tight">
        <div className="container" style={{ maxWidth: 820 }}>
          {edition ? (
            <article className="card">
              <p className="dim">Edição de {edition.date.split("-").reverse().join("/")} · gerada em {fmtDateTime(edition.generatedAt)}</p>
              <Markdown>{edition.markdown}</Markdown>
              {edition.sources.length > 0 && (
                <>
                  <h3 style={{ marginTop: 24 }}>Fontes consultadas</h3>
                  <ul className="dim" style={{ paddingLeft: "1.2em" }}>
                    {edition.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}
                  </ul>
                </>
              )}
            </article>
          ) : (
            <p className="notice">A edição de hoje ainda não está disponível. Volte em alguns minutos.</p>
          )}
        </div>
      </section>
    </>
  );
}
