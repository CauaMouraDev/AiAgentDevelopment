import type { Metadata } from "next";
import { ClickCinema } from "@/components/fx/ClickCinema";
import { CINEMA } from "@/components/fx/PageCinema";
import { Gestao } from "@/components/gestao/Gestao";
import { CashVsInstallmentsTool } from "@/components/tools/CashVsInstallments";
import { getMacroIndicators } from "@/lib/market";
import { FALLBACK_RATES } from "@/lib/finance";

export const metadata: Metadata = {
  title: "Gestão do bolso: pessoal, família e empresa",
  description: "Monte o raio-x das finanças pessoais, da família ou da empresa, receba o Índice FYP (Fix your pocket) de 0 a 100 e um plano de conserto com o ganho de cada passo.",
};

export const revalidate = 900;

export default async function GestaoPage() {
  const macro = await getMacroIndicators();
  const cdi = macro.cdi.ok ? macro.cdi.data : null;
  const ipca = macro.ipca12m.ok ? macro.ipca12m.data.value : FALLBACK_RATES.ipca;
  return (
    <>
      <section className="page-head fx-head scene-head">
        <ClickCinema scene="bolso" label={CINEMA["bolso-furado"]} />
        <div className="container">
          <span className="eyebrow">Modo de gestão</span>
          <h1>Conserte o seu bolso</h1>
          <p className="lead">
            Escolha o bolso: o seu, o da família ou o da empresa. Digite os números do mês e veja o <strong>Índice FYP</strong> (Fix your pocket), de 0 a 100,
            com o que está pesando e um plano de conserto em ordem de impacto. Marque um passo para ver quanto o índice sobe antes de fazer.
          </p>
        </div>
      </section>
      <div className="container section-tight">
        <Gestao />
      </div>
      <section className="section-tight" aria-labelledby="compras-t">
        <div className="container">
          <span className="eyebrow">Dívidas · antes de comprar</span>
          <h2 id="compras-t">Vai comprar algo? Veja se compensa parcelar</h2>
          <p className="muted" style={{ maxWidth: 760 }}>
            Parcela também é dívida. Se você já tem o dinheiro, compare o desconto à vista com o que esse dinheiro renderia aplicado até a última parcela.
          </p>
          <CashVsInstallmentsTool cdi={(cdi?.value ?? FALLBACK_RATES.cdi) / 100} ipca={ipca / 100} cdiLive={!!cdi} cdiDate={cdi?.referenceDate} />
        </div>
      </section>
    </>
  );
}
