import { compoundInterest, irRate } from "@/lib/finance";
import { fmtBRL, fmtPct } from "@/lib/format";
import { getMacroIndicators } from "@/lib/market";

const PRINCIPAL = 10_000;
const MONTHS = 12;

/**
 * Cartão "bolso" da página inicial: mostra o que acontece com R$ 10 mil em 12 meses a 100% do CDI do dia,
 * separando bruto, IR, líquido e real. Usa apenas o CDI e o IPCA oficiais do BCB.
 */
export async function PocketCard() {
  const m = await getMacroIndicators();
  if (!m.cdi.ok) {
    return (
      <div className="pocket">
        <span className="pocket-tag">Seu bolso em 12 meses</span>
        <p className="muted">O CDI do Banco Central está indisponível agora, então não mostramos a simulação.</p>
      </div>
    );
  }
  const cdi = m.cdi.data.value / 100;
  const ipca = m.ipca12m.ok ? m.ipca12m.data.value / 100 : undefined;
  const r = compoundInterest({ initial: PRINCIPAL, monthly: 0, annualRate: cdi, months: MONTHS, annualInflation: ipca });
  const realGain = r.realNetValue != null ? r.realNetValue - PRINCIPAL : null;

  // Barras proporcionais ao lucro bruto: o que vai para o IR, o que fica, o que a inflação come.
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / r.grossProfit) * 100)).toFixed(1)}%`;

  return (
    <div className="pocket">
      <div className="pocket-head">
        <span className="pocket-tag">Seu bolso em 12 meses</span>
        <span className="pocket-live"><i /> CDI de hoje</span>
      </div>
      <p className="pocket-intro">
        {fmtBRL(PRINCIPAL)} a 100% do CDI ({fmtPct(m.cdi.data.value)} a.a.) por 1 ano:
      </p>
      <ul className="pocket-rows">
        <li>
          <span className="pr-k">Rendimento bruto</span>
          <span className="pr-v">+ {fmtBRL(r.grossProfit)}</span>
          <span className="pocket-bar" style={{ width: "100%" }} />
        </li>
        <li>
          <span className="pr-k">Imposto de Renda ({(irRate(365) * 100).toLocaleString("pt-BR")}%)</span>
          <span className="pr-v down">− {fmtBRL(r.tax)}</span>
          <span className="pocket-bar bar-tax" style={{ width: pct(r.tax) }} />
        </li>
        <li>
          <span className="pr-k">Rendimento líquido</span>
          <span className="pr-v">+ {fmtBRL(r.netProfit)}</span>
          <span className="pocket-bar" style={{ width: pct(r.netProfit) }} />
        </li>
        {realGain != null && (
          <li>
            <span className="pr-k">Ganho real (descontado o IPCA)</span>
            <span className={`pr-v ${realGain >= 0 ? "up" : "down"}`}>{realGain >= 0 ? "+ " : "− "}{fmtBRL(Math.abs(realGain))}</span>
            <span className="pocket-bar bar-real" style={{ width: pct(Math.max(realGain, 0)) }} />
          </li>
        )}
      </ul>
      <p className="pocket-foot">
        CDI {m.cdi.data.referenceDate}{m.ipca12m.ok ? ` e IPCA 12m ${m.ipca12m.data.referenceDate}` : ""} · Banco Central.
        Simulação com a taxa de hoje constante; não é promessa de rentabilidade.
      </p>
    </div>
  );
}
