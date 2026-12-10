import type { Metadata } from "next";
import Link from "next/link";
import { IndicatorFolders } from "@/components/IndicatorFolders";
import { INDICATOR_GROUPS } from "@/content/indicadores";
import { PageFx } from "@/components/fx/PageFx";

export const metadata: Metadata = {
  title: "Indicadores financeiros",
  description: "Aprenda Selic, CDI, IPCA, P/L, P/VP, ROE, Dividend Yield, vacância de FIIs, Sharpe e outros indicadores.",
};

export default function IndicadoresPage() {
  return (
    <>
      <section className="page-head fx-head">
        <PageFx variant="rain" />
        <div className="container">
          <span className="eyebrow">Aprenda</span>
          <h1>Indicadores financeiros</h1>
          <p className="lead">
            O que cada indicador mede, como calcular e, principalmente, como interpretar. Nenhum indicador sozinho diz se
            um investimento é bom: eles são peças de uma análise maior. Escolha uma pasta por tema financeiro e depois o assunto.
          </p>
        </div>
      </section>
      <section className="section-tight">
        <div className="container">
          <IndicatorFolders groups={INDICATOR_GROUPS} />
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
