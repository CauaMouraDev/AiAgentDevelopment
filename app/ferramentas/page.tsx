import type { Metadata } from "next";
import { MarketStream } from "@/components/tools/MarketStream";
import { ToolsBoard } from "@/components/tools/ToolsBoard";
import { FALLBACK_RATES } from "@/lib/finance";
import { getIbovDaily, getMacroIndicators } from "@/lib/market";
import { getTesouroBonds, tesouroSource } from "@/lib/tesouro";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Ferramentas financeiras",
  description: "Doze ferramentas: renda fixa, renda passiva, preço justo, DCF com WACC, Monte Carlo, curva de juros e inflação implícita do Tesouro, financiamento SAC e Price, gestão de risco, marcação a mercado, Tesouro com juros semestrais, Renda+ e Educa+ e desempenho. Modo simples e avançado.",
};

export default async function FerramentasPage() {
  const [macro, ibov, td] = await Promise.all([getMacroIndicators(), getIbovDaily(), getTesouroBonds()]);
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
            Doze ferramentas de análise usadas por profissionais do mercado, de calculadoras de renda fixa a valuation por DCF, simulação de Monte Carlo e curva de juros do Tesouro ao vivo. No modo <strong>Simples</strong>, poucas perguntas e a resposta em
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
          <ToolsBoard {...rates} live={macro.cdi.ok} bonds={td.ok ? td.data.bonds : []} bondsSource={td.ok ? tesouroSource(td.data) : null} cdiDate={macro.cdi.ok ? macro.cdi.data.referenceDate : undefined} />
          <p className="notice notice-info" style={{ marginTop: 28 }}>
            Ferramentas educacionais: as contas são feitas no seu navegador e nada do que você digita é enviado ou guardado. Os
            resultados dependem das premissas informadas e não são recomendação de investimento (Resolução CVM 19/2021).
          </p>
        </div>
      </section>
    </>
  );
}
