import type { Metadata } from "next";
import Link from "next/link";
import { INDICATOR_GROUPS } from "@/content/indicadores";

export const metadata: Metadata = {
  title: "Indicadores financeiros",
  description: "Aprenda Selic, CDI, IPCA, P/L, P/VP, ROE, Dividend Yield, vacância de FIIs, Sharpe e outros indicadores.",
};

export default function IndicadoresPage() {
  return (
    <>
      <section className="page-head">
        <div className="container">
          <span className="eyebrow">Aprenda</span>
          <h1>Indicadores financeiros</h1>
          <p className="lead">
            O que cada indicador mede, como calcular e, principalmente, como interpretar. Nenhum indicador sozinho diz se
            um investimento é bom: eles são peças de uma análise maior.
          </p>
          <nav className="toc" aria-label="Grupos de indicadores">
            {INDICATOR_GROUPS.map((g) => <a key={g.id} href={`#${g.id}`} className="choice">{g.title}</a>)}
          </nav>
        </div>
      </section>
      <section className="section-tight">
        <div className="container">
          {INDICATOR_GROUPS.map((g) => (
            <div key={g.id} id={g.id} className="glossary-group glossary-item">
              <h2>{g.title}</h2>
              <p className="muted">{g.intro}</p>
              <div className="grid grid-2">
                {g.items.map((i) => (
                  <article key={i.id} id={i.id} className="card glossary-item">
                    <h3>{i.name}</h3>
                    <p>{i.what}</p>
                    {i.formula && <div className="formula">{i.formula}</div>}
                    {i.example && <p className="dim">{i.example}</p>}
                    <p className="muted"><strong>Como ler:</strong> {i.read}</p>
                    {i.caveat && <p className="notice" style={{ marginTop: 8 }}>{i.caveat}</p>}
                  </article>
                ))}
              </div>
            </div>
          ))}
          <div className="cta">
            <h2>Ficou com dúvida?</h2>
            <p className="lead" style={{ marginBottom: 20 }}>Pergunte ao FinAgent AI: ele explica qualquer indicador com exemplos e dados atuais.</p>
            <Link href="/agente" className="btn btn-primary">Perguntar ao FinAgent AI</Link>
          </div>
        </div>
      </section>
    </>
  );
}
