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

/** Arredonda para centavos, como num extrato: o IR é cobrado em centavos e o líquido = bruto − IR. */
export const cents = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export const annualToMonthly = (annual: number) => Math.pow(1 + annual, 1 / 12) - 1;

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
        ? "Sem incidência de IR (ex.: LCI/LCA e CRI/CRA emitidas até 31/12/2026, debêntures incentivadas e poupança, para pessoa física)."
        : tax === 0.05
          ? "IR de 5% sobre o lucro, em qualquer prazo: LCI, LCA, CRI e CRA emitidas a partir de 1º/01/2027 (Lei 15.588/2026)."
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
  /** Alíquota fixa de IR sobre o lucro, no lugar da tabela regressiva (ex.: 0,05 para LCI/LCA emitida a partir de 2027). */
  taxRate?: number;
  /** Prêmio somado à taxa pós-fixada, em decimal (ex.: Tesouro Selic = Selic + 0,0012). */
  spread?: number;
};

export type FixedIncomeComparison = {
  name: string;
  annualGrossRate: number;
  grossValue: number;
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
    if (o.kind === "pos_cdi") annual = cdiPctAnnual(market.cdi, o.rate) + (o.spread ?? 0);
    else if (o.kind === "prefixado") annual = o.rate;
    else annual = (1 + o.rate) * (1 + (market.ipca ?? 0)) - 1;

    const grossValue = cents(amount * Math.pow(1 + annual, years));
    const profit = grossValue - amount;
    const tax = cents(profit * (o.taxRate ?? (o.taxExempt ? 0 : irRate(days))));
    const netValue = grossValue - tax;
    const netAnnualRate = Math.pow(netValue / amount, 1 / years) - 1;
    const realNetAnnualRate = market.ipca === null ? null : (1 + netAnnualRate) / (1 + market.ipca) - 1;
    return { name: o.name, annualGrossRate: annual, grossValue, tax, netValue, netAnnualRate, realNetAnnualRate };
  });

  return {
    results: results.sort((a, b) => b.netValue - a.netValue),
    assumptions: [
      `CDI de ${(market.cdi * 100).toFixed(2)}% a.a. mantido constante durante todo o prazo (o CDI muda com a Selic).`,
      market.ipca === null
        ? "IPCA indisponível: aplicações IPCA+ foram calculadas só com a taxa real."
        : `IPCA de ${(market.ipca * 100).toFixed(2)}% a.a. (últimos 12 meses) usado como projeção de inflação - é uma premissa, não uma previsão.`,
      "Pós-fixado = percentual do CDI aplicado sobre a taxa DI diária (base 252), como fazem os bancos.",
      `IR pela tabela regressiva: ${(irRate(days) * 100).toFixed(1)}% para ${days} dias. LCI/LCA e similares emitidos até 31/12/2026 considerados isentos; os emitidos a partir de 1º/01/2027 pagam 5% (Lei 15.588/2026).`,
      "Prazo em dias corridos, ano de 365 dias. Não considera IOF, custódia, risco de crédito, liquidez nem marcação a mercado.",
    ],
  };
}
