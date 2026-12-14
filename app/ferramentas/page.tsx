import type { Metadata } from "next";
import { MarketStream } from "@/components/tools/MarketStream";
import { ToolsBoard } from "@/components/tools/ToolsBoard";
import { FALLBACK_RATES } from "@/lib/finance";
import { getIbovDaily, getMacroIndicators } from "@/lib/market";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "Ferramentas financeiras",
  description: "Calculadoras de renda fixa, renda passiva, preço justo, financiamento SAC e Price, gestão de risco, marcação a mercado e desempenho. Modo simples e modo avançado.",
};

export default async function FerramentasPage() {
  const [macro, ibov] = await Promise.all([getMacroIndicators(), getIbovDaily()]);
  const rates = {
    cdi: (macro.cdi.ok ? macro.cdi.data.value : FALLBACK_RATES.cdi) / 100,
    ipca: (macro.ipca12m.ok ? macro.ipca12m.data.value : FALLBACK_RATES.ipca) / 100,
    selic: (macro.selic.ok ? macro.selic.data.value : FALLBACK_RATES.selic) / 100,
  };
  return (
    <>
      <section className="page-head tools-head">
        <MarketStream candles={ibov.ok ? ibov.data : null} />
        <div className="container">
          <span className="eyebrow">Ferramentas</span>
          <h1>Mesa de ferramentas</h1>
          <p className="lead">
            Sete calculadoras usadas por profissionais do mercado. No modo <strong>Simples</strong>, poucas perguntas e a resposta em
            português claro. No modo <strong>Avançado</strong>, mais parâmetros, fórmulas e métricas técnicas.
          </p>
          <p className="dim tools-rates">
            CDI {(rates.cdi * 100).toFixed(2).replace(".", ",")}% · Selic {(rates.selic * 100).toFixed(2).replace(".", ",")}% · IPCA 12m{" "}
            {(rates.ipca * 100).toFixed(2).replace(".", ",")}% {macro.cdi.ok ? "(Banco Central)" : "(valores de referência: fonte indisponível agora)"}
          </p>
        </div>
      </section>
      <section className="section-tight">
        <div className="container">
          <ToolsBoard {...rates} live={macro.cdi.ok} cdiDate={macro.cdi.ok ? macro.cdi.data.referenceDate : undefined} />
          <p className="notice notice-info" style={{ marginTop: 28 }}>
            Ferramentas educacionais: as contas são feitas no seu navegador e nada do que você digita é enviado ou guardado. Os
            resultados dependem das premissas informadas e não são recomendação de investimento (Resolução CVM 19/2021).
          </p>
        </div>
      </section>
    </>
  );
}
