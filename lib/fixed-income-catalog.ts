import { OFERTAS, type Indexer, type ProductKind, type TermBucket } from "@/content/produtos";
import { cdiPctAnnual, irRate } from "@/lib/finance";
import { getMacroIndicators, getPoupanca } from "@/lib/market";
import { getTesouroBonds } from "@/lib/tesouro";
import type { DebentureSet } from "@/lib/anbima";
import { ir5Alcanca, ir5Rate } from "./ir-isentos";

export type FixedIncomeRow = {
  id: string;
  kind: ProductKind;
  name: string;
  issuer: string;
  indexer: Indexer;
  rateLabel: string; // como a taxa é anunciada, ex.: "IPCA + 7,23%"
  maturity: string | null; // aaaa-mm-dd; null = sem vencimento
  years: number | null;
  term: TermBucket | null; // null = sem vencimento (aparece em qualquer prazo)
  grossAnnual: number | null; // % a.a. estimado com as premissas
  netAnnual: number | null; // % a.a. após IR, se mantido até o vencimento
  realNetAnnual: number | null; // líquido descontado o IPCA 12m
  taxExempt: boolean;
  guarantee: string;
  liquidity: string;
  minimum: number | null;
  source: string;
  referenceDate: string; // aaaa-mm-dd ou dd/mm/aaaa como publicado
  stale?: boolean; // taxa do último fechamento (fora da vitrine de compra agora)
  code?: string; // código de negociação (debêntures)
  note?: string; // observação curta exibida sob a taxa
  alert?: string; // aviso de risco (ex.: taxa de estresse)
  link?: string; // ficha oficial do papel
};

export type FixedIncomeCatalog = {
  rows: FixedIncomeRow[];
  market: { selic: number | null; cdi: number | null; ipca: number | null; cdiRef: string | null; ipcaRef: string | null };
  unavailable: string[];
  assumptions: string[];
};

const pct = (v: number) => v.toFixed(2).replace(".", ",");

export function termBucket(years: number): TermBucket {
  if (years <= 1) return "ate1";
  if (years <= 3) return "1a3";
  if (years <= 5) return "3a5";
  return "mais5";
}

function yearsUntil(iso: string) {
  return (new Date(iso + "T00:00:00Z").getTime() - Date.now()) / (365.25 * 24 * 3600 * 1000);
}

/** Rentabilidade líquida anual equivalente, mantendo até o vencimento. */
function netOf(grossAnnual: number, years: number, exempt: boolean, fixedTax?: number) {
  if (fixedTax != null) return grossAnnual * (1 - fixedTax); // alíquota única sobre o rendimento (ex.: 5% da Lei 15.588/2026)
  if (exempt) return grossAnnual;
  const y = Math.max(years, 1 / 365);
  const gross = Math.pow(1 + grossAnnual / 100, y) - 1;
  const net = gross * (1 - irRate(Math.round(y * 365)));
  return (Math.pow(1 + net, 1 / y) - 1) * 100;
}

const realOf = (netAnnual: number | null, ipca: number | null) =>
  netAnnual === null || ipca === null ? null : ((1 + netAnnual / 100) / (1 + ipca / 100) - 1) * 100;

/** Linhas de debêntures do mercado secundário (taxa indicativa ANBIMA), para quem compra hoje pelo PU de mercado. */
export function debentureRowsOf(set: DebentureSet, cdi: number | null, ipca: number | null): FixedIncomeRow[] {
  const ref = set.refDate ?? "";
  const refBr = ref ? ref.split("-").reverse().join("/") : "data não informada";
  const out: FixedIncomeRow[] = [];
  for (const d of set.rows) {
    const years = yearsUntil(d.maturity);
    if (years < 30 / 365) continue;
    let gross: number | null, indexer: Indexer, rateLabel: string, stress: boolean;
    if (d.kind === "di+") {
      indexer = "CDI"; rateLabel = `CDI + ${pct(d.rate)}%`; stress = d.rate > 4;
      gross = cdi === null ? null : ((1 + cdi / 100) * (1 + d.rate / 100) - 1) * 100;
    } else if (d.kind === "di%") {
      indexer = "CDI"; rateLabel = `${pct(d.rate)}% do CDI`; stress = d.rate > 150;
      gross = cdi === null ? null : cdiPctAnnual(cdi / 100, d.rate / 100) * 100;
    } else if (d.kind === "ipca+") {
      indexer = "IPCA+"; rateLabel = `IPCA + ${pct(d.rate)}%`; stress = d.rate > 11;
      gross = ipca === null ? null : ((1 + d.rate / 100) * (1 + ipca / 100) - 1) * 100;
    } else {
      indexer = "Prefixado"; rateLabel = `${pct(d.rate)}% a.a.`; stress = cdi !== null && d.rate > cdi + 5;
      gross = d.rate;
    }
    const net = gross === null ? null : netOf(gross, years, false);
    const issuer = d.issuer.replace(/\s*\(\*+\)/g, "").replace(/\s+/g, " ").trim();
    out.push({
      id: `deb-${d.code}`,
      kind: "Debênture",
      code: d.code,
      name: `Debênture ${d.code}`,
      issuer,
      indexer,
      rateLabel,
      note: `Remuneração da emissão: ${d.index.replace(/^DI\b/, "CDI")}`,
      alert: stress ? "Taxa de estresse: muito acima de papéis parecidos, sinal de que o mercado vê risco alto de calote" : undefined,
      maturity: d.maturity,
      years,
      term: termBucket(years),
      grossAnnual: gross,
      netAnnual: net,
      realNetAnnual: realOf(net, ipca),
      taxExempt: false,
      guarantee: "Sem FGC (crédito privado: depende da empresa pagar)",
      liquidity: "Compra e venda no mercado secundário, pela corretora; preço varia e pode faltar comprador",
      minimum: d.pu != null && d.pu > 0 ? Math.round(d.pu * 100) / 100 : null,
      source: `ANBIMA · taxa indicativa de ${refBr}`,
      referenceDate: ref,
      link: `https://data.anbima.com.br/debentures/${d.code}/caracteristicas`,
    });
  }
  return out;
}

export async function getFixedIncomeCatalog(): Promise<FixedIncomeCatalog> {
  const [macro, tesouro, poupanca] = await Promise.all([getMacroIndicators(), getTesouroBonds(), getPoupanca()]);
  const selic = macro.selic.ok ? macro.selic.data.value : null;
  const cdi = macro.cdi.ok ? macro.cdi.data.value : null;
  const ipca = macro.ipca12m.ok ? macro.ipca12m.data.value : null;
  const unavailable: string[] = [];
  if (!tesouro.ok) unavailable.push(`Tesouro Direto (${tesouro.error})`);
  if (!poupanca.ok) unavailable.push(`Poupança (${poupanca.error})`);
  if (cdi === null) unavailable.push("CDI: rentabilidade estimada de títulos pós-fixados indisponível");
  if (ipca === null) unavailable.push("IPCA: rentabilidade estimada de títulos IPCA+ indisponível");

  const rows: FixedIncomeRow[] = [];

  if (tesouro.ok) {
    for (const b of tesouro.data.bonds) {
      const years = yearsUntil(b.maturity);
      let gross: number | null = null;
      let rateLabel: string;
      if (b.indexer === "Selic") {
        rateLabel = `Selic + ${pct(b.buyRate)}%`;
        // Rende a Selic efetiva (taxa over, colada no CDI), não a Selic meta.
        const over = cdi ?? (selic === null ? null : selic - 0.1);
        gross = over === null ? null : over + b.buyRate;
      } else if (b.indexer === "Prefixado") {
        rateLabel = `${pct(b.buyRate)}% a.a.`;
        gross = b.buyRate;
      } else if (b.indexer === "IPCA+") {
        rateLabel = `IPCA + ${pct(b.buyRate)}%`;
        gross = ipca === null ? null : ((1 + b.buyRate / 100) * (1 + ipca / 100) - 1) * 100;
      } else {
        rateLabel = `IGP-M + ${pct(b.buyRate)}%`; // sem projeção de IGP-M: não estimamos
      }
      const net = gross === null ? null : netOf(gross, years, false);
      rows.push({
        id: `td-${b.type}-${b.maturity}`,
        kind: "Tesouro Direto",
        name: b.name,
        issuer: "Tesouro Nacional",
        indexer: b.indexer,
        rateLabel,
        maturity: b.maturity,
        years,
        term: termBucket(years),
        grossAnnual: gross,
        netAnnual: net,
        realNetAnnual: realOf(net, ipca),
        taxExempt: false,
        guarantee: "Governo federal",
        liquidity: b.semiannualCoupons ? "Diária (paga juros semestrais)" : "Diária, a preço de mercado",
        minimum: b.minimum ?? Math.max(30, Math.ceil(b.buyPrice * 0.01 * 100) / 100),
        source: b.live ? `Tesouro Direto · taxa de agora (${b.asOf.slice(11, 16)})` : "Tesouro Transparente · último fechamento (fora da vitrine de compra agora)",
        referenceDate: b.asOf.slice(0, 10),
        stale: !b.live,
      });
    }
  }

  if (poupanca.ok) {
    rows.push({
      id: "poupanca",
      kind: "Poupança",
      name: "Poupança",
      issuer: "Bancos (regra única)",
      indexer: "Poupança",
      rateLabel: `${pct(poupanca.data.monthly)}% no mês`,
      maturity: null,
      years: null,
      term: null,
      grossAnnual: poupanca.data.annualized,
      netAnnual: poupanca.data.annualized,
      realNetAnnual: realOf(poupanca.data.annualized, ipca),
      taxExempt: true,
      guarantee: "FGC",
      liquidity: "Diária (rende no aniversário)",
      minimum: null,
      source: "Banco Central (SGS 195)",
      referenceDate: poupanca.data.periodStart,
    });
  }

  for (const [i, o] of OFERTAS.entries()) {
    const years = yearsUntil(o.maturity);
    if (years <= 0) continue; // oferta vencida
    let gross: number | null;
    let rateLabel: string;
    if (o.indexer === "CDI") {
      rateLabel = `${pct(o.rate)}% do CDI`;
      gross = cdi === null ? null : cdiPctAnnual(cdi / 100, o.rate / 100) * 100;
    } else if (o.indexer === "Prefixado") {
      rateLabel = `${pct(o.rate)}% a.a.`;
      gross = o.rate;
    } else {
      rateLabel = `IPCA + ${pct(o.rate)}%`;
      gross = ipca === null ? null : ((1 + o.rate / 100) * (1 + ipca / 100) - 1) * 100;
    }
    // Lei 15.588/2026: LCI/LCA/CRI/CRA/LIG emitidas ou integralizadas a partir de 2027 pagam 5% (sem data de emissão, vale a da referência da oferta).
    const five = o.taxExempt && ir5Alcanca(o.kind) ? ir5Rate(o.issueDate ?? o.referenceDate) : 0;
    const net = gross === null ? null : netOf(gross, years, o.taxExempt, five ? five : undefined);
    rows.push({
      id: `oferta-${i}`,
      kind: o.kind,
      name: `${o.kind} ${o.issuer}`,
      issuer: o.issuer + (o.rating ? ` · ${o.rating}` : ""),
      indexer: o.indexer,
      rateLabel,
      maturity: o.maturity,
      years,
      term: termBucket(years),
      grossAnnual: gross,
      netAnnual: net,
      realNetAnnual: realOf(net, ipca),
      taxExempt: o.taxExempt && !five,
      guarantee: o.fgc ? "FGC" : "Sem FGC",
      liquidity: o.liquidity,
      minimum: o.minimum,
      source: o.source,
      referenceDate: o.referenceDate,
    });
  }

  return {
    rows,
    market: {
      selic,
      cdi,
      ipca,
      cdiRef: macro.cdi.ok ? macro.cdi.data.referenceDate : null,
      ipcaRef: macro.ipca12m.ok ? macro.ipca12m.data.referenceDate : null,
    },
    unavailable,
    assumptions: [
      "Rentabilidades estimadas supondo que Selic, CDI e IPCA (acumulado em 12 meses) fiquem constantes até o vencimento. São premissas, não previsões.",
      "Líquido = após IR da tabela regressiva pelo prazo até o vencimento. Debêntures incentivadas e poupança não pagam IR para pessoa física; LCI, LCA, CRI, CRA e LIG são isentas se emitidas e integralizadas até 31/12/2026 e pagam 5% se emitidas ou integralizadas a partir de 1º/01/2027 (Lei 15.588/2026).",
      "Não considera taxa de custódia da B3 no Tesouro Direto (0,20% a.a. sobre o que passar de R$ 10 mil no Tesouro Selic, e sobre todo o valor nos demais títulos), IOF em resgates antes de 30 dias nem marcação a mercado em vendas antecipadas.",
      "Títulos IGP-M+ não têm rentabilidade estimada por falta de uma projeção oficial do IGP-M nesta página.",
      "Renda+ e Educa+: a data exibida é o fim dos pagamentos mensais; os pagamentos começam antes (ver regras de cada título).",
    ],
  };
}
