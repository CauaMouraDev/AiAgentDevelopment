/**
 * IR mensal de renda variável da pessoa física, com compensação de prejuízos. Puro, sem rede.
 *
 * Regras (ver lib/tax-rules.ts para fonte e situação da conferência):
 *  - Três "gavetas" que não se misturam: operações comuns (15%), day trade (20%) e FII/Fiagro (20%).
 *  - Ações à vista em operações comuns: lucro isento no mês em que as VENDAS somam até R$ 20 mil. O lucro isento
 *    não consome prejuízo acumulado; o prejuízo desse mês é guardado normalmente.
 *  - Prejuízo passa para os meses seguintes, sem prazo, só dentro da mesma gaveta. Nunca volta para meses anteriores.
 *  - DARF abaixo de R$ 10 não é emitido: soma no mês seguinte. Vence no último dia útil do mês seguinte.
 */
import { addDaysYmd, addMonthsYmd, isBusinessDay } from "./calendar";

export const RV_RATES = { comum: 0.15, daytrade: 0.2, fii: 0.2 } as const;
export const RV_EXEMPT_SALES = 20_000;
export const DARF_MIN = 10;
export type Bucket = keyof typeof RV_RATES;
export const BUCKETS = Object.keys(RV_RATES) as Bucket[];

export type RVMonth = {
  month: string; // AAAA-MM
  stockSales: number; // total vendido de ações à vista em operações comuns
  stocks: number; // lucro (+) ou prejuízo (−) dessas vendas
  others: number; // ETFs de ações, BDRs, opções, futuros em operações comuns (sem isenção)
  daytrade: number;
  fii: number;
};
export type Losses = Record<Bucket, number>;

const cents = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

/** Último dia útil do mês seguinte ao da apuração. */
export function darfDue(month: string) {
  let d = addDaysYmd(addMonthsYmd(`${month}-01`, 2), -1);
  while (!isBusinessDay(d)) d = addDaysYmd(d, -1);
  return d;
}

export function rvTax(months: RVMonth[], initial: Partial<Losses> = {}) {
  const loss: Losses = { comum: 0, daytrade: 0, fii: 0 };
  for (const b of BUCKETS) loss[b] = Math.max(0, initial[b] ?? 0);
  let pending = 0;
  const rows = [...months].sort((a, b) => (a.month < b.month ? -1 : 1)).map((m) => {
    const exempt = m.stocks > 0 && m.stockSales <= RV_EXEMPT_SALES ? m.stocks : 0;
    const result: Losses = { comum: m.stocks - exempt + m.others, daytrade: m.daytrade, fii: m.fii };
    const used: Losses = { comum: 0, daytrade: 0, fii: 0 }, base: Losses = { ...used }, tax: Losses = { ...used };
    for (const b of BUCKETS) {
      if (result[b] < 0) loss[b] = cents(loss[b] - result[b]);
      else {
        used[b] = Math.min(loss[b], result[b]);
        loss[b] = cents(loss[b] - used[b]);
        base[b] = cents(result[b] - used[b]);
        tax[b] = cents(base[b] * RV_RATES[b]);
      }
    }
    const due = cents(tax.comum + tax.daytrade + tax.fii);
    const total = cents(due + pending);
    const darf = total >= DARF_MIN ? total : 0;
    const carriedIn = pending;
    pending = darf ? 0 : total;
    const withoutLosses = cents(BUCKETS.reduce((s, b) => s + Math.max(0, result[b]) * RV_RATES[b], 0));
    return { ...m, exempt, result, used, base, tax, due, carriedIn, darf, pending, dueDate: darfDue(m.month), losses: { ...loss }, saved: cents(withoutLosses - due) };
  });
  const sum = (f: (r: (typeof rows)[number]) => number) => cents(rows.reduce((s, r) => s + f(r), 0));
  return { rows, losses: { ...loss }, pending, totalTax: sum((r) => r.due), totalSaved: sum((r) => r.saved), totalExempt: sum((r) => r.exempt) };
}
