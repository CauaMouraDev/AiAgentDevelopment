/**
 * Cálculos financeiros determinísticos usados pelo site e pelo FinAgent AI.
 * Todos devolvem as premissas usadas, para que possam ser explicadas ao usuário.
 */

/** Taxas usadas só quando as fontes oficiais (BCB) estão fora do ar: mesmas em todo o site, para os números baterem. */
export const FALLBACK_RATES = { selic: 13.75, cdi: 13.65, ipca: 4.82 } as const; // BCB, conferidas em 15/12/2026

export const IR_TABLE = [
  { maxDays: 180, rate: 0.225 },
  { maxDays: 360, rate: 0.2 },
  { maxDays: 720, rate: 0.175 },
  { maxDays: Infinity, rate: 0.15 },
] as const;

/** Alíquota de IR da tabela regressiva da renda fixa, pelo prazo em dias corridos. */
export function irRate(days: number) {
  return IR_TABLE.find((r) => days <= r.maxDays)!.rate;
}

/**
 * IOF regressivo sobre o rendimento em resgates com menos de 30 dias corridos (Decreto 6.306/2007, art. 32 e anexo).
 * Índice = dia corrido (1 a 29); a partir do 30º dia, zero.
 */
export const IOF_TABLE = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3] as const;
export const iofRate = (days: number) => (!Number.isFinite(days) || days >= 30 || days < 1 ? 0 : IOF_TABLE[Math.floor(days) - 1] / 100);

/**
 * Rendimento líquido na ordem legal: bruto → IOF (sobre o bruto) → IR (sobre o bruto menos o IOF).
 * O capital aplicado nunca é tributado. `irAliquota` permite alíquota fixa (ex.: 0 isento, 0,05 Lei 15.588/2026).
 */
export function netYield(gross: number, days: number, irAliquota?: number, iofApplies = true) {
  const g = Math.max(0, gross); // prejuízo não gera IR/IOF
  const iof = iofApplies ? g * iofRate(days) : 0;
  const ir = (g - iof) * (irAliquota ?? irRate(days));
  return { gross, iof, ir, net: gross - iof - ir };
}

/** Dias úteis aproximados para um prazo em dias corridos (252 por ano de 365), quando não há datas reais. */
export const approxBusinessDays = (calendarDays: number) => (calendarDays * 252) / 365;

/** Rendimento bruto (fração do capital) de `pct` do CDI (1,1 = 110%) por `du` dias úteis, com CDI anual constante. */
export function cdiGross(cdi: number, pct: number, du: number) {
  const d = Math.pow(1 + cdi, 1 / 252) - 1;
  return Math.pow(1 + d * pct, du) - 1;
}

/** % do CDI que gera o rendimento bruto `gross` (fração) em `du` dias úteis: inverso de cdiGross. */
export function cdiPctForGross(cdi: number, gross: number, du: number) {
  const d = Math.pow(1 + cdi, 1 / 252) - 1;
  if (!(d > 0) || !(du > 0) || gross <= -1) return NaN;
  return (Math.pow(1 + gross, 1 / du) - 1) / d;
}

/**
 * Equivalência exata entre um título tributado (CDB) e um isento ou de alíquota fixa (LCI/LCA), comparando
 * os rendimentos LÍQUIDOS depois da capitalização diária (não a aproximação taxa ÷ (1 − IR)).
 * Devolve o % do CDI do CDB que empata com a LCI e o % da LCI que empata com o CDB.
 */
export function cdiEquivalence(p: { cdi: number; days: number; du?: number; lciPct: number; cdbPct: number; lciTax?: number }) {
  const du = p.du ?? approxBusinessDays(p.days);
  const lciTax = p.lciTax ?? 0;
  const ir = irRate(p.days), iof = iofRate(p.days);
  const lciNet = cdiGross(p.cdi, p.lciPct, du) * (1 - lciTax);
  const cdbEquivalent = cdiPctForGross(p.cdi, lciNet / ((1 - ir) * (1 - iof)), du);
  const cdbNet = cdiGross(p.cdi, p.cdbPct, du) * (1 - iof) * (1 - ir);
  const lciEquivalent = cdiPctForGross(p.cdi, cdbNet / (1 - lciTax), du);
  return { cdbEquivalent, lciEquivalent, du, ir, iof };
}

/** Juros compostos: VF = VP × (1 + i)^n + PMT × ((1 + i)^n − 1) / i (aportes ao fim; `start` = no início). */
export function futureValue(pv: number, i: number, n: number, pmt = 0, start = false) {
  if (!Number.isFinite(pv) || !Number.isFinite(i) || !Number.isFinite(n) || n < 0 || i <= -1) return NaN;
  const g = Math.pow(1 + i, n);
  const ann = i === 0 ? n : (g - 1) / i;
  return pv * g + pmt * ann * (start ? 1 + i : 1);
}
export const presentValue = (fv: number, i: number, n: number) => (i <= -1 ? NaN : fv / Math.pow(1 + i, n));
export const realRate = (nominal: number, inflation: number) => (1 + nominal) / (1 + inflation) - 1;
export const ipcaPlusNominal = (ipca: number, real: number) => (1 + ipca) * (1 + real) - 1;
export const accumulated = (returns: number[]) => returns.reduce((v, r) => v * (1 + r), 1) - 1;
export const cagr = (fv: number, pv: number, years: number) => (pv > 0 && fv >= 0 && years > 0 ? Math.pow(fv / pv, 1 / years) - 1 : NaN);
export const dailyRate = (annual: number) => Math.pow(1 + annual, 1 / 252) - 1;

/** Arredonda para centavos, como num extrato: o IR é cobrado em centavos e o líquido = bruto − IR. */
export const cents = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export const annualToMonthly = (annual: number) => Math.pow(1 + annual, 1 / 12) - 1;
export const monthlyToAnnual = (monthly: number) => Math.pow(1 + monthly, 12) - 1;

/**
 * Taxa anual de quem rende `pct` do CDI (1,1 = 110%). Convenção do mercado: o percentual incide sobre a taxa
 * DI diária (base 252 dias úteis), não sobre a taxa anual. Ex.: 110% de um CDI de 13,65% = 15,11% a.a., não 15,02%.
 */
export function cdiPctAnnual(cdi: number, pct: number) {
  return Math.pow(1 + (Math.pow(1 + cdi, 1 / 252) - 1) * pct, 252) - 1;
}

/** Inverso de cdiPctAnnual: que % do CDI rende a taxa anual `annual`. */
export function cdiPctFor(cdi: number, annual: number) {
  const d = Math.pow(1 + cdi, 1 / 252) - 1;
  return d > 0 ? (Math.pow(1 + annual, 1 / 252) - 1) / d : NaN;
}

export type CompoundInput = {
  initial: number; // aporte inicial (R$)
  monthly: number; // aporte mensal (R$), feito ao fim de cada mês
  annualRate: number; // taxa nominal anual, decimal (0.12 = 12% a.a.)
  months: number;
  annualInflation?: number; // decimal, opcional - para calcular valor real
  /** "regressivo" aplica a tabela da renda fixa por aporte; número aplica alíquota fixa sobre o lucro; "isento" = 0 */
  tax?: "regressivo" | "isento" | number;
};

export type CompoundResult = {
  invested: number;
  grossValue: number;
  grossProfit: number;
  tax: number;
  netValue: number;
  netProfit: number;
  realNetValue: number | null; // em reais de hoje
  realAnnualRate: number | null;
  yearly: Array<{ month: number; invested: number; gross: number }>;
  assumptions: string[];
};

export function compoundInterest(input: CompoundInput): CompoundResult {
  const { initial, monthly, annualRate, months, annualInflation, tax = "regressivo" } = input;
  const i = annualToMonthly(annualRate);

  // Cada aporte é acompanhado separadamente para aplicar o IR pelo prazo de cada um.
  const contributions: Array<{ amount: number; month: number }> = [];
  if (initial > 0) contributions.push({ amount: initial, month: 0 });
  for (let m = 1; m <= months; m++) if (monthly > 0) contributions.push({ amount: monthly, month: m });

  let grossValue = 0;
  let taxTotal = 0;
  for (const c of contributions) {
    const held = months - c.month;
    const fv = c.amount * Math.pow(1 + i, held);
    const profit = fv - c.amount;
    const rate = tax === "isento" ? 0 : tax === "regressivo" ? irRate(Math.round((held * 365) / 12)) : tax;
    grossValue += fv;
    taxTotal += profit * rate;
  }

  const invested = initial + monthly * months;
  grossValue = cents(grossValue);
  taxTotal = cents(taxTotal);
  const netValue = grossValue - taxTotal;

  const yearly: CompoundResult["yearly"] = [];
  let balance = initial;
  let inv = initial;
  yearly.push({ month: 0, invested: inv, gross: balance });
  for (let m = 1; m <= months; m++) {
    balance = balance * (1 + i) + monthly;
    inv += monthly;
    if (m % 12 === 0 || m === months) yearly.push({ month: m, invested: inv, gross: balance });
  }

  let realNetValue: number | null = null;
  let realAnnualRate: number | null = null;
  if (annualInflation !== undefined) {
    realNetValue = netValue / Math.pow(1 + annualInflation, months / 12);
    realAnnualRate = (1 + annualRate) / (1 + annualInflation) - 1;
  }

  const assumptions = [
    `Taxa nominal de ${(annualRate * 100).toFixed(2)}% a.a., convertida para ${(i * 100).toFixed(4)}% a.m. por capitalização composta.`,
    "Taxa constante durante todo o período (na prática, taxas pós-fixadas variam).",
    "Aportes mensais feitos ao final de cada mês; aporte inicial no mês zero.",
    tax === "regressivo"
      ? "IR pela tabela regressiva (22,5% até 180 dias, 20% até 360, 17,5% até 720, 15% acima), aplicado sobre o lucro de cada aporte conforme o seu prazo (mês médio de 30,4 dias corridos)."
      : tax === "isento"
        ? "Sem incidência de IR (ex.: LCI/LCA, CRI/CRA e LIG emitidas e integralizadas até 31/12/2026, debêntures incentivadas e poupança, para pessoa física)."
        : tax === 0.05
          ? "IR de 5% sobre o lucro, em qualquer prazo: LCI, LCA, CRI, CRA e LIG emitidas ou integralizadas a partir de 1º/01/2027 (Lei 15.588/2026)."
          : `IR de ${(tax * 100).toFixed(1)}% sobre o lucro total.`,
    "Não considera IOF (incide só em resgates com menos de 30 dias), taxas de custódia/administração nem come-cotas.",
  ];
  if (annualInflation !== undefined) {
    assumptions.push(
      `Inflação constante de ${(annualInflation * 100).toFixed(2)}% a.a. para converter o valor líquido em poder de compra de hoje (valor real).`,
    );
  }

  return {
    invested,
    grossValue,
    grossProfit: grossValue - invested,
    tax: taxTotal,
    netValue,
    netProfit: netValue - invested,
    realNetValue,
    realAnnualRate,
    yearly,
    assumptions,
  };
}

export type FixedIncomeOption = {
  name: string;
  kind: "pos_cdi" | "prefixado" | "ipca_mais";
  rate: number; // pos_cdi: % do CDI (decimal, 1.0 = 100%); prefixado: % a.a.; ipca_mais: taxa real a.a.
  taxExempt: boolean;
  /** Alíquota fixa de IR sobre o lucro, no lugar da tabela regressiva (ex.: 0,05 para LCI/LCA emitida ou integralizada a partir de 2027). */
  taxRate?: number;
  /** Prêmio somado à taxa pós-fixada, em decimal (ex.: Tesouro Selic = Selic + 0,0012). */
  spread?: number;
};

export type FixedIncomeComparison = {
  name: string;
  /** Conta feita, em texto simples, para a explicação reproduzir exatamente a metodologia executada */
  method: string;
  annualGrossRate: number;
  grossValue: number;
  /** IOF (já incluído em `tax`) */
  iof: number;
  tax: number;
  netValue: number;
  netAnnualRate: number;
  realNetAnnualRate: number | null;
};

/**
 * Compara aplicações de renda fixa num mesmo prazo, com taxas (CDI e IPCA) mantidas constantes.
 * Prazo em dias corridos; ano = 365 dias corridos (simplificação da base 252 dias úteis).
 */
export function compareFixedIncome(
  amount: number,
  days: number,
  options: FixedIncomeOption[],
  market: { cdi: number; ipca: number | null },
): { results: FixedIncomeComparison[]; assumptions: string[] } {
  const years = days / 365;
  const results = options.map((o) => {
    let annual: number;
    // CDI + spread é composto (fator DI × fator do spread), como em lib/rf-core; não se soma à taxa anual
    if (o.kind === "pos_cdi") annual = (1 + cdiPctAnnual(market.cdi, o.rate)) * (1 + (o.spread ?? 0)) - 1;
    else if (o.kind === "prefixado") annual = o.rate;
    else annual = (1 + o.rate) * (1 + (market.ipca ?? 0)) - 1;

    const grossValue = cents(amount * Math.pow(1 + annual, years));
    const profit = grossValue - amount;
    // IOF (resgate antes de 30 dias, só nos tributados) e depois IR sobre (rendimento − IOF): ordem legal
    const taxed = o.taxRate === undefined && !o.taxExempt;
    const t = netYield(profit, days, taxed ? undefined : o.taxRate ?? 0, taxed);
    const iof = cents(t.iof);
    const tax = cents(t.ir) + iof;
    const netValue = grossValue - tax;
    const netAnnualRate = Math.pow(netValue / amount, 1 / years) - 1;
    const realNetAnnualRate = market.ipca === null ? null : (1 + netAnnualRate) / (1 + market.ipca) - 1;
    const p2 = (v: number) => (v * 100).toFixed(2).replace(".", ",");
    const method =
      o.kind === "pos_cdi"
        ? `${p2(o.rate)}% do CDI: CDI diário = (1 + ${p2(market.cdi)}%)^(1/252) − 1; taxa do título = (1 + CDI diário × ${o.rate.toFixed(4).replace(".", ",")})^252 − 1 = ${p2(annual - (o.spread ?? 0))}% a.a.${o.spread ? ` + ${p2(o.spread)}%` : ""} (capitalização diária; não é ${p2(market.cdi)}% × ${o.rate.toFixed(2).replace(".", ",")} = ${p2(market.cdi * o.rate)}%)`
        : o.kind === "ipca_mais"
          ? `IPCA + ${p2(o.rate)}%: (1 + IPCA ${p2(market.ipca ?? 0)}%) × (1 + ${p2(o.rate)}%) − 1 = ${p2(annual)}% a.a.`
          : `Prefixado ${p2(o.rate)}% a.a.`;
    return { name: o.name, method, annualGrossRate: annual, grossValue, iof, tax, netValue, netAnnualRate, realNetAnnualRate };
  });

  return {
    results: results.sort((a, b) => b.netValue - a.netValue),
    assumptions: [
      `CDI de ${(market.cdi * 100).toFixed(2)}% a.a. mantido constante durante todo o prazo (o CDI muda com a Selic).`,
      market.ipca === null
        ? "IPCA indisponível: aplicações IPCA+ foram calculadas só com a taxa real."
        : `IPCA de ${(market.ipca * 100).toFixed(2)}% a.a. (últimos 12 meses) usado como projeção de inflação - é uma premissa, não uma previsão.`,
      "Pós-fixado = percentual do CDI aplicado sobre a taxa DI diária (base 252), como fazem os bancos.",
      `IR pela tabela regressiva: ${(irRate(days) * 100).toFixed(1)}% para ${days} dias. LCI/LCA e similares emitidos e integralizados até 31/12/2026 considerados isentos; os emitidos ou integralizados a partir de 1º/01/2027 pagam 5% (Lei 15.588/2026).`,
      "Prazo em dias corridos, ano de 365 dias. IOF regressivo nos resgates antes de 30 dias (Decreto 6.306/2007), descontado antes do IR. Não considera custódia, risco de crédito, liquidez nem marcação a mercado.",
    ],
  };
}
