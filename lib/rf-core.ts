/**
 * Núcleo único de simulação de renda fixa, usado pela calculadora (/ferramentas) e pelo FinAgent.
 * Puro: sem navegador, sem rede e sem modelo de linguagem. Recebe tudo o que precisa (inclusive o CDI)
 * e devolve os parâmetros efetivamente usados, para que qualquer pessoa reproduza a conta.
 *
 * Unidades: taxas são FRAÇÕES decimais (0,1365 = 13,65% a.a.); a conversão de "%" acontece uma vez,
 * na fronteira (ferramenta do chat ou campo da calculadora). Dinheiro em reais, sem arredondamento
 * intermediário; os campos `*Cents` trazem o valor arredondado para exibição (extrato).
 *
 * Fórmulas (domínio: taxas > −100%, prazo ≥ 1 dia):
 *  - DI diário d = (1 + CDI)^(1/252) − 1
 *  - p do CDI:      fator = (1 + p·d)^DU
 *  - CDI + spread:  fator = (1 + d)^DU × (1 + s)^(DU/252)      (s em fração a.a., base 252)
 *  - prefixado i:   fator = (1 + i)^(DU/252)
 *  - IPCA + r:      fator = (1 + IPCA)^(DC/365) × (1 + r)^(DU/252)  (IPCA projetado, premissa)
 *  - IOF (resgate < 30 dias corridos) sobre o rendimento; IR sobre (rendimento − IOF), alíquota pelos dias corridos.
 */
import { addDaysYmd, addMonthsYmd, businessDaysBetween, calendarDaysBetween, todaySP } from "./calendar";
import { iofRate, irRate } from "./finance";

export const RF_CORE_VERSION = "rf-core 1.0.0 (2026-12-21)";

export type RFTerm =
  | { unit: "dias"; n: number }
  | { unit: "meses"; n: number }
  | { unit: "anos"; n: number }
  | { unit: "datas"; start: string; end: string };

/**
 * - "simplificada": ano = 252 dias úteis e 365 corridos; mês = 21 úteis e 365/12 corridos (arredondado);
 *   dias corridos → úteis por 252/365. É a convenção das calculadoras de mercado sem datas.
 * - "calendario": data final real (soma de meses/anos mantendo o dia) e dias úteis pelo calendário
 *   nacional (feriados ANBIMA/B3 de lib/calendar). Remuneração usa úteis; IR/IOF usam corridos.
 */
export type RFConvention = "simplificada" | "calendario";

export type RFIndexer =
  | { type: "cdi_pct"; pct: number } // 1,10 = 110% do CDI
  | { type: "cdi_spread"; spread: number } // 0,011 = CDI + 1,10 p.p. a.a.
  | { type: "prefixado"; rate: number } // 0,11 = 11% a.a.
  | { type: "ipca_mais"; real: number }; // 0,06 = IPCA + 6% a.a.

export type RFTax = { regime: "regressivo" } | { regime: "isento" } | { regime: "fixo"; rate: number };

export type RFInput = {
  principal: number;
  term: RFTerm;
  convention?: RFConvention;
  /** Data de aplicação (AAAA-MM-DD). Padrão: hoje em Brasília. */
  start?: string;
  indexer: RFIndexer;
  market: { cdi: number; ipca?: number | null; ref?: string | null; source?: string };
  tax: RFTax;
  /** IOF regressivo em resgates antes de 30 dias (CDB sim; LCI/LCA não). Padrão: só quando o regime é regressivo. */
  iof?: boolean;
  /** Custo anual (custódia/administração) em fração do saldo, cobrado pró-rata. Padrão 0. */
  annualCost?: number;
};

export type RFResult = {
  ok: true;
  version: string;
  scenarioId: string;
  params: Required<Omit<RFInput, "annualCost" | "iof">> & { iof: boolean; annualCost: number };
  convention: RFConvention;
  conventionNote: string;
  startDate: string;
  endDate: string;
  calendarDays: number;
  businessDays: number;
  dailyDi: number | null;
  factor: number;
  annualEquivalent: number;
  grossBalance: number;
  grossGain: number;
  costs: number;
  iofRate: number;
  iof: number;
  irRate: number;
  irBase: number;
  ir: number;
  netBalance: number;
  netGain: number;
  netAnnual: number;
  realNetAnnual: number | null;
  cents: { grossBalance: number; grossGain: number; iof: number; ir: number; netBalance: number; netGain: number };
  formula: string;
  substitution: string;
  sources: string[];
  warnings: string[];
};

export type RFError = { ok: false; error: string; field?: string };

const c2 = (v: number) => Math.round((v + Math.sign(v) * Number.EPSILON) * 100) / 100;
const p = (v: number, d = 2) => (v * 100).toFixed(d).replace(".", ",");
const brl = (v: number) => "R$ " + c2(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const br = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;

/** Prazo → datas, dias corridos e dias úteis, conforme a convenção. */
export function resolveTerm(term: RFTerm, convention: RFConvention, start: string) {
  if (term.unit === "datas") {
    const dc = calendarDaysBetween(term.start, term.end);
    return {
      start: term.start, end: term.end, dc,
      du: convention === "calendario" ? businessDaysBetween(term.start, term.end) : (dc * 252) / 365,
    };
  }
  const n = term.n;
  const end =
    term.unit === "dias" ? addDaysYmd(start, Math.round(n)) : addMonthsYmd(start, Math.round(term.unit === "anos" ? n * 12 : n));
  if (convention === "calendario") {
    return { start, end, dc: calendarDaysBetween(start, end), du: businessDaysBetween(start, end) };
  }
  if (term.unit === "anos") return { start, end, dc: Math.round(n * 365), du: n * 252 };
  if (term.unit === "meses") return { start, end, dc: Math.round((n * 365) / 12), du: n * 21 };
  return { start, end, dc: Math.round(n), du: (Math.round(n) * 252) / 365 };
}

export function validateRF(i: RFInput): RFError | null {
  if (!Number.isFinite(i.principal) || i.principal <= 0) return { ok: false, field: "principal", error: "Informe um valor aplicado maior que zero." };
  if (i.term.unit !== "datas" && (!Number.isFinite(i.term.n) || i.term.n <= 0)) return { ok: false, field: "term", error: "Informe um prazo maior que zero." };
  if (i.term.unit === "datas" && !(i.term.end > i.term.start)) return { ok: false, field: "term", error: "A data final precisa ser depois da inicial." };
  if (!Number.isFinite(i.market.cdi) || i.market.cdi <= -1) return { ok: false, field: "cdi", error: "CDI inválido." };
  const x = i.indexer;
  const v = x.type === "cdi_pct" ? x.pct : x.type === "cdi_spread" ? x.spread : x.type === "prefixado" ? x.rate : x.real;
  if (!Number.isFinite(v) || v <= -1 || (x.type === "cdi_pct" && v < 0)) return { ok: false, field: "rate", error: "Taxa inválida." };
  if (x.type === "cdi_pct" && v > 5) return { ok: false, field: "rate", error: "Percentual do CDI deve vir como fração (1,10 = 110%)." };
  if (x.type === "ipca_mais" && (i.market.ipca == null || !Number.isFinite(i.market.ipca))) return { ok: false, field: "ipca", error: "IPCA+ precisa de uma projeção de IPCA." };
  if (i.tax.regime === "fixo" && !(i.tax.rate >= 0 && i.tax.rate < 1)) return { ok: false, field: "tax", error: "Alíquota fixa inválida." };
  return null;
}

/** Identificador estável do cenário (mesmas entradas → mesmo id), para reabrir a conta em outra tela. */
export function scenarioId(i: unknown) {
  const s = JSON.stringify(i);
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); }
  return "rf-" + (h >>> 0).toString(36);
}

export function simulateRF(input: RFInput): RFResult | RFError {
  const bad = validateRF(input);
  if (bad) return bad;
  const convention = input.convention ?? "simplificada";
  const start = input.start ?? (input.term.unit === "datas" ? input.term.start : todaySP());
  const t = resolveTerm(input.term, convention, start);
  const cdi = input.market.cdi;
  const d = Math.pow(1 + cdi, 1 / 252) - 1;
  const x = input.indexer;
  let factor: number, formula: string, substitution: string;
  if (x.type === "cdi_pct") {
    factor = Math.pow(1 + x.pct * d, t.du);
    formula = "fator = (1 + %CDI × DI diário)^DU, DI diário = (1 + CDI)^(1/252) − 1";
    substitution = `DI diário = (1 + ${p(cdi)}%)^(1/252) − 1 = ${p(d, 6)}%; fator = (1 + ${x.pct.toFixed(4).replace(".", ",")} × ${p(d, 6)}%)^${fmtDu(t.du)} = ${factor.toFixed(8).replace(".", ",")}`;
  } else if (x.type === "cdi_spread") {
    factor = Math.pow(1 + d, t.du) * Math.pow(1 + x.spread, t.du / 252);
    formula = "fator = (1 + DI diário)^DU × (1 + spread)^(DU/252)";
    substitution = `fator = (1 + ${p(d, 6)}%)^${fmtDu(t.du)} × (1 + ${p(x.spread)}%)^(${fmtDu(t.du)}/252) = ${factor.toFixed(8).replace(".", ",")}`;
  } else if (x.type === "prefixado") {
    factor = Math.pow(1 + x.rate, t.du / 252);
    formula = "fator = (1 + taxa)^(DU/252)";
    substitution = `fator = (1 + ${p(x.rate)}%)^(${fmtDu(t.du)}/252) = ${factor.toFixed(8).replace(".", ",")}`;
  } else {
    const ipca = input.market.ipca as number;
    factor = Math.pow(1 + ipca, t.dc / 365) * Math.pow(1 + x.real, t.du / 252);
    formula = "fator = (1 + IPCA projetado)^(DC/365) × (1 + juro real)^(DU/252)";
    substitution = `fator = (1 + ${p(ipca)}%)^(${t.dc}/365) × (1 + ${p(x.real)}%)^(${fmtDu(t.du)}/252) = ${factor.toFixed(8).replace(".", ",")}`;
  }
  const annualCost = input.annualCost ?? 0;
  const grossBalance0 = input.principal * factor;
  const costs = annualCost > 0 ? grossBalance0 * (1 - Math.pow(1 - annualCost, t.dc / 365)) : 0;
  const grossBalance = grossBalance0 - costs;
  const grossGain = grossBalance - input.principal;
  const iofOn = input.iof ?? input.tax.regime === "regressivo";
  const taxable = Math.max(0, grossGain); // prejuízo não gera IR/IOF; o principal nunca é tributado
  const iofR = iofOn ? iofRate(t.dc) : 0;
  const iof = taxable * iofR;
  const irR = input.tax.regime === "regressivo" ? irRate(t.dc) : input.tax.regime === "isento" ? 0 : input.tax.rate;
  const irBase = taxable - iof;
  const ir = irBase * irR;
  const netBalance = grossBalance - iof - ir;
  const netGain = netBalance - input.principal;
  const years = t.dc / 365;
  const netAnnual = Math.pow(netBalance / input.principal, 1 / years) - 1;
  const ipca = input.market.ipca;
  const realNetAnnual = ipca == null ? null : (1 + netAnnual) / (1 + ipca) - 1;
  const annualEquivalent = Math.pow(factor, 252 / t.du) - 1;

  const warnings: string[] = [];
  if (convention === "simplificada" && input.term.unit !== "dias") {
    const real = calendarDaysBetween(t.start, t.end);
    warnings.push(
      `Convenção simplificada: ${input.term.unit === "anos" ? `${input.term.n} ano(s) = ${fmtDu(t.du)} dias úteis e ${t.dc} corridos` : `${input.term.unit === "meses" ? input.term.n : ""} meses = ${fmtDu(t.du)} dias úteis e ${t.dc} corridos`}. ` +
        `Pelo calendário, de ${br(t.start)} a ${br(t.end)} são ${real} dias corridos e ${businessDaysBetween(t.start, t.end)} úteis.`,
    );
  }
  if (input.tax.regime === "regressivo" && [180, 360, 720].some((b) => Math.abs(t.dc - b) <= 2))
    warnings.push(`Prazo perto de uma faixa do IR (180, 360 ou 720 dias corridos): ${t.dc} dias → alíquota de ${p(irR, 1)}%.`);
  if (x.type !== "prefixado") warnings.push(`CDI de ${p(cdi)}% a.a. mantido constante no prazo; o CDI real muda com a Selic.`);
  if (x.type === "ipca_mais") warnings.push(`IPCA projetado de ${p(ipca as number)}% a.a. é premissa, não previsão.`);
  if (annualCost === 0) warnings.push("Sem custos de custódia/taxas; não considera risco de crédito, liquidez nem marcação a mercado.");

  const params = {
    principal: input.principal, term: input.term, convention, start: t.start, indexer: x,
    market: { cdi, ipca: ipca ?? null, ref: input.market.ref ?? null, source: input.market.source ?? "premissa informada" },
    tax: input.tax, iof: iofOn, annualCost,
  } as RFResult["params"];
  return {
    ok: true, version: RF_CORE_VERSION, scenarioId: scenarioId(params), params,
    convention,
    conventionNote: convention === "simplificada"
      ? "Convenção simplificada (ano = 252 dias úteis / 365 corridos), a mesma da calculadora."
      : "Datas reais: dias úteis pelo calendário nacional de feriados (remuneração) e dias corridos (IR e IOF).",
    startDate: t.start, endDate: t.end, calendarDays: t.dc, businessDays: t.du,
    dailyDi: x.type === "prefixado" ? null : d,
    factor, annualEquivalent, grossBalance, grossGain, costs,
    iofRate: iofR, iof, irRate: irR, irBase, ir, netBalance, netGain, netAnnual, realNetAnnual,
    cents: { grossBalance: c2(grossBalance), grossGain: c2(grossGain), iof: c2(iof), ir: c2(ir), netBalance: c2(netBalance), netGain: c2(netGain) },
    formula, substitution:
      `${substitution}; bruto = ${brl(input.principal)} × fator = ${brl(grossBalance)}; ` +
      `IR = ${p(irR, 1)}% × (${brl(grossGain)}${iof ? ` − IOF ${brl(iof)}` : ""}) = ${brl(ir)}; líquido = ${brl(netBalance)}`,
    sources: [input.market.source ? `CDI: ${input.market.source}${input.market.ref ? ` (ref. ${input.market.ref})` : ""}` : "CDI informado como premissa",
      "IR: Lei 11.033/2004, art. 1º (tabela regressiva)", "IOF: Decreto 6.306/2007, art. 32 e anexo"],
    warnings,
  };
}

const fmtDu = (du: number) => (Number.isInteger(du) ? String(du) : du.toFixed(2).replace(".", ","));
