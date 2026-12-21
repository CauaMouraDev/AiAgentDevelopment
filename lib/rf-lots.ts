/**
 * Renda fixa com vários aportes (lotes) e resgates parciais, e taxa de empate resolvida numericamente.
 * Puro, sem rede. Mesmas fórmulas de lib/rf-core (fator do CDI por dias úteis; IR/IOF por dias corridos de cada lote).
 *
 * Regras:
 *  - Cada aporte é um lote com data e custo próprios; IR e IOF incidem só sobre o rendimento do lote, pelo prazo dele.
 *  - Num resgate parcial, a parte resgatada de cada lote leva o custo proporcional; o restante do lote fica com o
 *    custo que sobrou. Assim o mesmo rendimento nunca é tributado duas vezes e o principal nunca é tributado.
 *  - Ordem de resgate: "fifo" (lotes mais antigos primeiro, a mais comum em CDB) ou "proporcional"; confira o contrato.
 *  - Resgate pedido em valor LÍQUIDO: resolve o bruto necessário por bisseção.
 */
import { businessDaysBetween, calendarDaysBetween } from "./calendar";
import { iofRate, irRate } from "./finance";

export type Lot = { date: string; principal: number };
export type LotState = { date: string; cost: number; units: number };
export type RedeemOrder = "fifo" | "proporcional";

export type Market = { cdi: number; pct: number }; // pct do CDI em fração (1,1 = 110%)
export type TaxMode = { regime: "regressivo" } | { regime: "isento" } | { regime: "fixo"; rate: number };

/** Fator acumulado de `pct` do CDI entre duas datas (dias úteis reais). */
export function cdiFactor(m: Market, from: string, to: string) {
  const d = Math.pow(1 + m.cdi, 1 / 252) - 1;
  return Math.pow(1 + m.pct * d, businessDaysBetween(from, to));
}

/** Valor bruto de cada lote numa data. "units" = fração ainda não resgatada do lote original. */
export function lotValues(lots: LotState[], m: Market, at: string) {
  return lots.map((l) => {
    const gross = l.units > 0 ? (l.cost / l.units) * l.units * cdiFactor(m, l.date, at) : 0;
    return { ...l, gross, gain: gross - l.cost, dc: calendarDaysBetween(l.date, at) };
  });
}

function taxOf(gain: number, dc: number, tax: TaxMode, iof: boolean) {
  const g = Math.max(0, gain);
  const iofV = iof ? g * iofRate(dc) : 0;
  const rate = tax.regime === "regressivo" ? irRate(dc) : tax.regime === "isento" ? 0 : tax.rate;
  return { iof: iofV, ir: (g - iofV) * rate, irRate: rate };
}

export type RedeemRow = { date: string; dc: number; grossOut: number; costOut: number; gain: number; iof: number; ir: number; irRate: number; net: number };

/**
 * Resgata `gross` reais brutos da posição em `at`. Devolve as linhas por lote, os totais e a posição restante.
 * Se `gross` passar do saldo, resgata tudo.
 */
export function redeemGross(lots: LotState[], m: Market, at: string, gross: number, opts: { tax: TaxMode; iof?: boolean; order?: RedeemOrder }) {
  const vals = lotValues(lots, m, at).filter((v) => v.gross > 0);
  const total = vals.reduce((s, v) => s + v.gross, 0);
  const want = Math.min(Math.max(0, gross), total);
  const iof = opts.iof ?? opts.tax.regime === "regressivo";
  const take = new Map<number, number>(); // índice → fração do lote resgatada
  if ((opts.order ?? "fifo") === "proporcional") {
    vals.forEach((_, i) => take.set(i, total > 0 ? want / total : 0));
  } else {
    let left = want;
    [...vals.keys()].sort((a, b) => (vals[a].date < vals[b].date ? -1 : vals[a].date > vals[b].date ? 1 : a - b)).forEach((i) => {
      const t = Math.min(left, vals[i].gross);
      take.set(i, vals[i].gross > 0 ? t / vals[i].gross : 0);
      left -= t;
    });
  }
  const rows: RedeemRow[] = [];
  const remaining: LotState[] = [];
  vals.forEach((v, i) => {
    const f = take.get(i) ?? 0;
    const grossOut = v.gross * f, costOut = v.cost * f, gain = grossOut - costOut;
    if (f > 0) {
      const t = taxOf(gain, v.dc, opts.tax, iof);
      rows.push({ date: v.date, dc: v.dc, grossOut, costOut, gain, iof: t.iof, ir: t.ir, irRate: t.irRate, net: grossOut - t.iof - t.ir });
    }
    if (f < 1 - 1e-12) remaining.push({ date: v.date, cost: v.cost * (1 - f), units: v.units * (1 - f) });
  });
  const sum = (k: keyof RedeemRow) => rows.reduce((s, r) => s + (r[k] as number), 0);
  return { rows, gross: sum("grossOut"), cost: sum("costOut"), gain: sum("gain"), iof: sum("iof"), ir: sum("ir"), net: sum("net"), remaining };
}

/** Resgate pedido em valor líquido: acha o bruto que entrega `net` (bisseção). `ok: false` se o saldo líquido não basta. */
export function redeemNet(lots: LotState[], m: Market, at: string, net: number, opts: { tax: TaxMode; iof?: boolean; order?: RedeemOrder }) {
  const all = redeemGross(lots, m, at, Infinity, opts);
  if (net > all.net + 1e-9) return { ok: false as const, available: all.net, ...all };
  let lo = 0, hi = all.gross;
  for (let k = 0; k < 200 && hi - lo > 1e-10; k++) {
    const mid = (lo + hi) / 2;
    if (redeemGross(lots, m, at, mid, opts).net < net) lo = mid; else hi = mid;
  }
  return { ok: true as const, ...redeemGross(lots, m, at, hi, opts) };
}

export const toLots = (aportes: Lot[]): LotState[] => aportes.map((a) => ({ date: a.date, cost: a.principal, units: 1 }));

// ───────────────────────── Taxa de empate numérica ─────────────────────────

export type BreakEven =
  | { status: "unica"; value: number; iterations: number; residual: number }
  | { status: "qualquer"; note: string }
  | { status: "nenhuma"; note: string; bounds: [number, number] };

/**
 * Resolve x em [lo, hi] tal que f(x) = 0, para f crescente ou decrescente (bisseção com diagnóstico).
 * - "qualquer": f é (numericamente) zero nos dois extremos e no meio, ex.: prazo zero, sem rendimento a comparar.
 * - "nenhuma": f não muda de sinal no intervalo, ex.: carência/custos tornam um lado sempre melhor.
 */
export function solveBreakEven(f: (x: number) => number, lo = 0, hi = 5, tol = 1e-10): BreakEven {
  const flo = f(lo), fhi = f(hi), fmid = f((lo + hi) / 2);
  const eps = 1e-9;
  if (Math.abs(flo) < eps && Math.abs(fhi) < eps && Math.abs(fmid) < eps)
    return { status: "qualquer", note: "O resultado não depende da taxa nesse intervalo (por exemplo, prazo sem rendimento): qualquer taxa empata." };
  if (flo * fhi > 0)
    return { status: "nenhuma", note: "Nenhuma taxa no intervalo iguala os dois líquidos: um lado é sempre melhor.", bounds: [lo, hi] };
  let a = lo, b = hi, fa = flo, k = 0;
  for (; k < 300 && b - a > tol; k++) {
    const mid = (a + b) / 2, fm = f(mid);
    if (fm === 0) { a = b = mid; break; }
    if (fa * fm < 0) b = mid; else { a = mid; fa = fm; }
  }
  const value = (a + b) / 2;
  return { status: "unica", value, iterations: k, residual: f(value) };
}

/**
 * % do CDI que um produto tributado precisa pagar para empatar, em valor líquido na mesma data focal, com um produto
 * de referência — com datas reais, custos anuais e IOF. Diferente da fórmula fechada, aceita fluxos e custos diferentes.
 */
export function breakEvenCdiPct(p: {
  principal: number; start: string; end: string; cdi: number;
  ref: { pct: number; tax: TaxMode; iof?: boolean; annualCost?: number };
  other: { tax: TaxMode; iof?: boolean; annualCost?: number };
  bounds?: [number, number];
}) {
  const netOf = (pct: number, s: { tax: TaxMode; iof?: boolean; annualCost?: number }) => {
    const lots = toLots([{ date: p.start, principal: p.principal }]);
    const r = redeemGross(lots, { cdi: p.cdi, pct }, p.end, Infinity, { tax: s.tax, iof: s.iof });
    const dc = calendarDaysBetween(p.start, p.end);
    const cost = s.annualCost ? r.gross * (1 - Math.pow(1 - s.annualCost, dc / 365)) : 0;
    return r.net - cost;
  };
  const target = netOf(p.ref.pct, p.ref);
  const [lo, hi] = p.bounds ?? [0, 5];
  return { target, ...solveBreakEven((x) => netOf(x, p.other) - target, lo, hi) };
}
