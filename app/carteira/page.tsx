import type { Metadata } from "next";
import { CompoundSimulator } from "@/components/CompoundSimulator";
import { PortfolioBuilder } from "@/components/PortfolioBuilder";
import { CashVsInstallmentsTool } from "@/components/tools/CashVsInstallments";
import { WalletStudio } from "@/components/wallet/WalletStudio";
import { getTesouroBonds } from "@/lib/tesouro";
import { FALLBACK_RATES } from "@/lib/finance";
import { getMacroIndicators } from "@/lib/market";
import { CINEMA } from "@/components/fx/PageCinema";
import { ClickCinema } from "@/components/fx/ClickCinema";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Monte sua carteira",
  description: "Descubra seu perfil de investidor, veja uma alocação de referência e simule juros compostos com IR e inflação.",
};

export default async function CarteiraPage() {
  const [macro, td] = await Promise.all([getMacroIndicators(), getTesouroBonds().catch(() => null)]);
  // Plano de reinvestimento: só títulos à venda agora; o último fechamento entra apenas para tipos fora da vitrine
  const liveIx = new Set(td?.ok ? td.data.bonds.filter((b) => b.live).map((b) => b.indexer) : []);
  const tesouro = td?.ok
    ? td.data.bonds.filter((b) => b.live || !liveIx.has(b.indexer)).map((b) => ({ name: b.name, indexer: b.indexer, maturity: b.maturity, buyRate: b.buyRate, semiannualCoupons: b.semiannualCoupons }))
    : [];
  const tdDate = td?.ok ? td.data.referenceDate.split("-").reverse().join("/") + (td.data.liveTime ? ` às ${td.data.liveTime}` : "") : null;
  const cdi = macro.cdi.ok ? macro.cdi.data : null;
  const ipca = macro.ipca12m.ok ? macro.ipca12m.data : null;
  const rateSource = [
    cdi ? `Taxa inicial = CDI de ${cdi.value.toFixed(2).replace(".", ",")}% a.a. (BCB, ${cdi.referenceDate}).` : "CDI indisponível no momento; taxa inicial ilustrativa.",
    ipca ? `Inflação inicial = IPCA 12 meses de ${ipca.value.toFixed(2).replace(".", ",")}% (BCB, ${ipca.referenceDate}).` : "IPCA indisponível no momento; inflação inicial ilustrativa.",
  ].join(" ");

  return (
    <>
      <section className="page-head fx-head scene-head">
        <ClickCinema scene="carteira" label={CINEMA["carteira-fatias"]} />
        <div className="container">
          <span className="eyebrow">Planejamento</span>
          <h1>Monte sua carteira</h1>
          <p className="lead">
            Uma boa carteira começa pelo perfil: prazo, objetivo e o quanto você aguenta ver o patrimônio oscilar.
            Responda a 22 perguntas em 4 etapas e receba um estudo do seu perfil com dashboard, projeção do patrimônio e uma carteira de referência detalhada por produto.
          </p>
        </div>
      </section>
      <section className="section-tight">
        <div className="container"><PortfolioBuilder cdi={cdi?.value ?? null} ipca={ipca?.value ?? null} /></div>
      </section>
      <section className="section-tight" id="anexar" aria-labelledby="anexar-t">
        <div className="container">
          <span className="eyebrow">Carteira real</span>
          <h2 id="anexar-t">Anexe sua carteira e veja o raio-X</h2>
          <p className="muted" style={{ maxWidth: 820 }}>
            Envie o extrato da B3 ou da corretora, escreva seus investimentos ou adicione um a um. Calculamos a alocação, o <strong>Índice FYP de aderência</strong> ao seu perfil,
            os indicadores fundamentalistas de cada ação e FII e um plano para a renda fixa que está perto de vencer.
          </p>
          <WalletStudio cdi={(cdi?.value ?? FALLBACK_RATES.cdi) / 100} ipca={(ipca?.value ?? FALLBACK_RATES.ipca) / 100} cdiLive={!!cdi} tesouro={tesouro} tesouroAsOf={tdDate} />
        </div>
      </section>
      <section className="section-tight" aria-labelledby="compras-t">
        <div className="container">
          <span className="eyebrow">Carteira no dia a dia</span>
          <h2 id="compras-t">À vista ou parcelado, com o dinheiro rendendo</h2>
          <p className="muted" style={{ maxWidth: 760 }}>
            Sua reserva aplicada pode pagar parte das compras. Compare o desconto à vista com o rendimento que o dinheiro teria até a última parcela.
          </p>
          <CashVsInstallmentsTool cdi={(cdi?.value ?? FALLBACK_RATES.cdi) / 100} ipca={(ipca?.value ?? FALLBACK_RATES.ipca) / 100} cdiLive={!!cdi} cdiDate={cdi?.referenceDate} />
        </div>
      </section>
      <section className="section">
        <div className="container">
          <span className="eyebrow">Simulador</span>
          <h2>Juros compostos: quanto seu dinheiro pode virar</h2>
          <p className="muted" style={{ maxWidth: 760 }}>
            Veja a diferença entre valor <strong>bruto</strong> (antes do IR), <strong>líquido</strong> (depois do IR) e{" "}
            <strong>real</strong> (descontada a inflação, em poder de compra de hoje).
          </p>
          <CompoundSimulator defaultRate={cdi ? Math.round(cdi.value * 100) / 100 : null}
            defaultInflation={ipca ? Math.round(ipca.value * 100) / 100 : null} rateSource={rateSource} />
        </div>
      </section>
    </>
  );
}
