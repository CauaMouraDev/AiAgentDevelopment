/**
 * Ferramentas financeiras (cálculos puros, sem efeitos colaterais). Todas as taxas em decimal (0,1 = 10%).
 * Conteúdo educacional: resultados dependem das premissas informadas e não são recomendação de investimento.
 */

import { cdiEquivalence, cdiPctAnnual, iofRate, irRate, netYield } from "./finance";
import { simulateRF } from "./rf-core";
import { ir5Rate } from "./ir-isentos";

// ───────────────────────── Tributação de renda fixa ─────────────────────────

// IR regressivo (Lei 11.033/2004) e IOF regressivo (Decreto 6.306/2007): fonte única em lib/finance.ts
export { iofRate, irRate };

export type RFRow = { name: string; gross: number; iof: number; ir: number; net: number; netAnnual: number; realAnnual: number };

/** Compara CDB (tributado) e LCI/LCA (isenta até 2026; 5% se emitida ou integralizada a partir de 2027) indexados ao CDI. */
export function compareFixedIncome(p: { amount: number; days: number; cdi: number; cdbPct: number; lciPct: number; ipca: number; /** IR da LCI/LCA: 0 (emitida até 2026) ou 0,05 (a partir de 2027, Lei 15.588/2026) */ lciTax?: number }) {
  const t = Math.max(1, p.days) / 365;
  const lciTax = p.lciTax ?? 0;
  // Mesmo núcleo do FinAgent (lib/rf-core): (1 + %CDI × DI diário)^DU, DU = dias corridos × 252/365 sem datas reais
  const row = (name: string, pct: number, taxed: boolean): RFRow => {
    const r = simulateRF({
      principal: p.amount, term: { unit: "dias", n: Math.max(1, p.days) }, convention: "simplificada", start: "2000-01-03",
      indexer: { type: "cdi_pct", pct }, market: { cdi: p.cdi },
      tax: taxed ? { regime: "regressivo" } : lciTax ? { regime: "fixo", rate: lciTax } : { regime: "isento" }, iof: taxed, // LCI/LCA: sem IOF
    });
    if (!r.ok) return { name, gross: NaN, iof: NaN, ir: NaN, net: NaN, netAnnual: NaN, realAnnual: NaN };
    const net = r.netGain;
    const netAnnual = Math.pow(1 + net / p.amount, 1 / t) - 1;
    return { name, gross: r.grossGain, iof: r.iof, ir: r.ir, net, netAnnual, realAnnual: (1 + netAnnual) / (1 + p.ipca) - 1 };
  };
  const cdb = row("CDB", p.cdbPct, true);
  const lci = row("LCI/LCA", p.lciPct, false);
  const ir = irRate(p.days);
  // Equivalência exata pelos rendimentos líquidos após a capitalização diária (inclui IOF abaixo de 30 dias)
  const eq = cdiEquivalence({ cdi: p.cdi, days: Math.max(1, p.days), lciPct: p.lciPct, cdbPct: p.cdbPct, lciTax });
  return {
    cdb, lci, ir, iof: iofRate(p.days),
    /** % do CDI que um CDB precisa pagar para empatar com a LCI */
    cdbEquivalent: eq.cdbEquivalent,
    /** % do CDI que a LCI precisa pagar para empatar com o CDB */
    lciEquivalent: eq.lciEquivalent,
    lciTax,
    winner: cdb.net >= lci.net ? "CDB" : "LCI/LCA",
    diff: Math.abs(cdb.net - lci.net),
  };
}

/** Inflação implícita: IPCA que faz o prefixado e o IPCA+ renderem o mesmo (equação de Fisher). */
export const breakevenInflation = (pre: number, realIpca: number) => (1 + pre) / (1 + realIpca) - 1;

// ───────────────────────── Matemática financeira ─────────────────────────

export const toMonthly = (annual: number) => Math.pow(1 + annual, 1 / 12) - 1;
export const toAnnual = (monthly: number) => Math.pow(1 + monthly, 12) - 1;

/** Meses para sair de `pv` e chegar em `fv` aportando `pmt` por mês a uma taxa mensal `i`. Infinity se não chega. */
export function monthsToGoal(pv: number, pmt: number, fv: number, i: number) {
  if (pv >= fv) return 0;
  if (i === 0) return pmt > 0 ? Math.ceil((fv - pv) / pmt) : Infinity;
  const num = fv * i + pmt, den = pv * i + pmt;
  if (den <= 0 || num / den <= 0) return Infinity;
  const n = Math.log(num / den) / Math.log(1 + i);
  return n > 0 && Number.isFinite(n) ? Math.ceil(n) : Infinity;
}

/** Valor presente de uma renda mensal por n meses (anuidade). */
export const annuityPV = (pmt: number, i: number, n: number) => (i === 0 ? pmt * n : (pmt * (1 - Math.pow(1 + i, -n))) / i);

// ───────────────────────── Renda passiva ─────────────────────────

export function passiveIncome(p: { income: number; realRate: number; current: number; monthly: number; years?: number | null; swr?: number | null }) {
  const i = toMonthly(p.realRate);
  // Perpetuidade: vive só dos juros reais, sem consumir o patrimônio
  const perpetual = i > 0 ? p.income / i : Infinity;
  // Consumindo o patrimônio ao longo de N anos
  const depleting = p.years ? annuityPV(p.income, i, p.years * 12) : null;
  // Regra de retirada segura (ex.: 4% ao ano)
  const bySwr = p.swr ? (p.income * 12) / p.swr : null;
  const target = depleting ?? perpetual;
  const months = monthsToGoal(p.current, p.monthly, target, i);
  return { perpetual, depleting, bySwr, target, months, monthlyRate: i };
}

// ───────────────────────── Valuation ─────────────────────────

export const bazin = (dps: number, minYield: number) => (minYield > 0 ? dps / minYield : NaN);
export const graham = (eps: number, bvps: number) => (eps > 0 && bvps > 0 ? Math.sqrt(22.5 * eps * bvps) : NaN);
/** Modelo de Gordon: preço = D1 / (k − g). Só vale com k > g. */
export const gordon = (d0: number, k: number, g: number) => (k > g ? (d0 * (1 + g)) / (k - g) : NaN);
export const capm = (rf: number, beta: number, erp: number) => rf + beta * erp;
/** Crescimento perpétuo que o preço atual embute no modelo de Gordon (DCF reverso). */
export const impliedGrowth = (price: number, d0: number, k: number) => (price > 0 ? (price * k - d0) / (price + d0) : NaN);
export const marginOfSafety = (fair: number, price: number) => (fair > 0 ? (fair - price) / fair : NaN);

// ───────────────────────── Financiamento ─────────────────────────

export type LoanRow = { n: number; payment: number; interest: number; amort: number; balance: number };

export function amortize(p: { pv: number; i: number; n: number; system: "price" | "sac"; fee?: number; extra?: number }) {
  const rows: LoanRow[] = [];
  const fee = p.fee ?? 0, extra = p.extra ?? 0;
  let bal = p.pv;
  const pricePmt = p.i === 0 ? p.pv / p.n : (p.pv * p.i) / (1 - Math.pow(1 + p.i, -p.n));
  const sacAmort = p.pv / p.n;
  for (let k = 1; k <= p.n && bal > 0.005; k++) {
    const interest = bal * p.i;
    let amort = p.system === "price" ? pricePmt - interest : sacAmort;
    amort = Math.min(bal, amort + extra);
    bal -= amort;
    rows.push({ n: k, payment: amort + interest + fee, interest, amort, balance: Math.max(0, bal) });
  }
  const totalPaid = rows.reduce((s, r) => s + r.payment, 0);
  const totalInterest = rows.reduce((s, r) => s + r.interest, 0);
  return { rows, totalPaid, totalInterest, totalFees: fee * rows.length, months: rows.length, cet: irr(p.pv, rows.map((r) => r.payment)) };
}

/** TIR mensal de um empréstimo (recebe pv, paga os fluxos). Bisseção: robusta e sem derivada. */
export function irr(pv: number, flows: number[]) {
  if (!flows.length) return NaN;
  const npv = (r: number) => flows.reduce((s, f, k) => s + f / Math.pow(1 + r, k + 1), 0) - pv;
  let lo = -0.99, hi = 1;
  if (npv(lo) * npv(hi) > 0) return NaN;
  for (let it = 0; it < 200; it++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

// ───────────────────────── Gestão de risco (trade) ─────────────────────────

/**
 * Tamanho de posição pelo risco. `lossMoney` é a perda ESTIMADA se a ordem for executada exatamente no stop;
 * `gapLoss` simula a abertura com salto de preço `gapPct` além do stop (o stop não garante o preço). Sem alavancagem:
 * a quantidade nunca passa do capital.
 */
export function positionSize(p: { capital: number; riskPct: number; entry: number; stop: number; target?: number | null; lot?: number; winRate?: number | null; costPerTrade?: number; gapPct?: number }) {
  const lot = Math.max(1, p.lot ?? 1);
  const perShare = Math.abs(p.entry - p.stop);
  const riskMoney = p.capital * p.riskPct;
  const byRisk = perShare > 0 ? Math.floor(riskMoney / perShare / lot) * lot : 0;
  const byCapital = p.entry > 0 ? Math.floor(p.capital / p.entry / lot) * lot : 0;
  const qty = Math.max(0, Math.min(byRisk, byCapital));
  const limitedByCapital = byCapital < byRisk;
  const long = p.stop < p.entry;
  const reward = p.target ? (long ? p.target - p.entry : p.entry - p.target) : null;
  const rr = reward !== null && perShare > 0 ? reward / perShare : null;
  const cost = p.costPerTrade ?? 0;
  const lossMoney = qty * perShare + cost * 2;
  const gapPct = p.gapPct ?? 0.05;
  const gapLoss = qty * (perShare + p.entry * gapPct) + cost * 2;
  const gainMoney = reward !== null ? qty * reward - cost * 2 : null;
  const w = p.winRate ?? null;
  const expectancyR = rr !== null && w !== null ? w * rr - (1 - w) : null;
  const breakevenWin = rr !== null && rr > 0 ? 1 / (1 + rr) : null;
  const kelly = rr !== null && w !== null && rr > 0 ? w - (1 - w) / rr : null;
  return {
    qty, perShare, riskMoney, position: qty * p.entry, positionPct: p.capital > 0 ? (qty * p.entry) / p.capital : 0,
    limitedByCapital, long, rr, lossMoney, gapLoss, gapPct, gainMoney, expectancyR, breakevenWin, kelly,
    validStop: perShare > 0 && (p.target == null || (long ? p.target > p.entry : p.target < p.entry)),
  };
}

// ───────────────────────── Marcação a mercado ─────────────────────────

/** Fluxos de um título com vencimento em `years` (cupom anual em `coupon`, pago semestralmente) e face 1000. */
function bondFlows(years: number, coupon: number) {
  const flows: Array<{ t: number; v: number }> = [];
  if (coupon <= 0) return [{ t: years, v: 1000 }];
  const c = 1000 * (Math.pow(1 + coupon, 0.5) - 1); // cupom semestral equivalente (padrão do Tesouro)
  for (let t = years; t > 1e-9; t -= 0.5) flows.unshift({ t, v: c });
  flows[flows.length - 1].v += 1000;
  return flows;
}

export function bondPrice(years: number, rate: number, coupon = 0) {
  return bondFlows(years, coupon).reduce((s, f) => s + f.v / Math.pow(1 + rate, f.t), 0);
}

export function bondRisk(years: number, rate: number, coupon = 0) {
  const flows = bondFlows(years, coupon);
  const price = bondPrice(years, rate, coupon);
  const macaulay = flows.reduce((s, f) => s + (f.t * f.v) / Math.pow(1 + rate, f.t), 0) / price;
  const modified = macaulay / (1 + rate);
  const convexity = flows.reduce((s, f) => s + (f.t * (f.t + 1) * f.v) / Math.pow(1 + rate, f.t + 2), 0) / price;
  return { price, macaulay, modified, convexity };
}

/** Variação de preço para um choque de juros (exata e pela aproximação duration + convexidade). */
export function rateShock(years: number, rate: number, shock: number, coupon = 0) {
  const r = bondRisk(years, rate, coupon);
  const exact = bondPrice(years, Math.max(-0.99, rate + shock), coupon) / r.price - 1;
  const approx = -r.modified * shock + 0.5 * r.convexity * shock * shock;
  return { exact, approx, ...r };
}

// ───────────────────────── Métricas de desempenho ─────────────────────────

export function parseReturns(text: string) {
  return text
    .split(/[\s;]+/)
    .map((s) => s.trim().replace("%", "").replace(",", "."))
    .filter(Boolean)
    .map(Number)
    .filter((v) => Number.isFinite(v) && v > -100 && v < 1000)
    .map((v) => v / 100);
}

/**
 * Métricas de desempenho de retornos mensais. `rfMonthly` = CDI real de cada mês (mesmo período, BCB série 4391);
 * sem ele, usa `rfAnnual` constante (simulação, identificada na tela). Retornos capitalizados geometricamente.
 */
export function performance(returns: number[], rfAnnual: number, rfMonthly?: number[] | null) {
  const n = returns.length;
  if (n < 2) return null;
  const hist = rfMonthly && rfMonthly.length === n ? rfMonthly : null;
  const rfs = hist ?? returns.map(() => toMonthly(rfAnnual));
  const rfM = rfs.reduce((s, r) => s + r, 0) / n;
  const mean = returns.reduce((s, r) => s + r, 0) / n;
  const sd = Math.sqrt(returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (n - 1));
  const excess = returns.map((r, k) => r - rfs[k]);
  const exMean = excess.reduce((s, r) => s + r, 0) / n;
  const exSd = Math.sqrt(excess.reduce((s, r) => s + (r - exMean) ** 2, 0) / (n - 1));
  const downs = excess.map((r) => Math.min(0, r));
  const dd = Math.sqrt(downs.reduce((s, r) => s + r * r, 0) / n);
  const cumulative = returns.reduce((v, r) => v * (1 + r), 1) - 1;
  const annual = Math.pow(1 + cumulative, 12 / n) - 1;
  const vol = sd * Math.sqrt(12);
  let peak = 1, v = 1, maxDD = 0;
  const curve = [1], ddCurve = [0];
  for (const r of returns) {
    v *= 1 + r; peak = Math.max(peak, v);
    const d = v / peak - 1; maxDD = Math.min(maxDD, d);
    curve.push(v); ddCurve.push(d);
  }
  const sorted = [...returns].sort((a, b) => a - b);
  const varHist = -sorted[Math.floor(0.05 * (n - 1))];
  const tail = sorted.slice(0, Math.max(1, Math.ceil(0.05 * n)));
  const cvar = -tail.reduce((s, r) => s + r, 0) / tail.length;
  const varParam = -(mean - 1.645 * sd);
  const m3 = returns.reduce((s, r) => s + (r - mean) ** 3, 0) / n;
  const m4 = returns.reduce((s, r) => s + (r - mean) ** 4, 0) / n;
  const pop = Math.sqrt(returns.reduce((s, r) => s + (r - mean) ** 2, 0) / n);
  const rfCurve = rfs.reduce<number[]>((c, r) => (c.push(c[c.length - 1] * (1 + r)), c), [1]);
  return {
    n, mean, sd, cumulative, annual, vol,
    // Sharpe ex-post: média do excesso mensal sobre o CDI ÷ desvio do excesso × √12
    sharpe: exSd > 0 ? (exMean / exSd) * Math.sqrt(12) : NaN,
    sortino: dd > 0 ? (exMean / dd) * Math.sqrt(12) : NaN,
    rfHistorical: !!hist, rfCurve, rfMeanMonthly: rfM,
    maxDD, calmar: maxDD < 0 ? annual / -maxDD : NaN,
    varHist, varParam, cvar,
    skew: pop > 0 ? m3 / pop ** 3 : 0, kurt: pop > 0 ? m4 / pop ** 4 - 3 : 0,
    positive: returns.filter((r) => r > 0).length / n,
    best: sorted[n - 1], worst: sorted[0],
    rfCumulative: rfCurve[n] - 1,
    curve, ddCurve,
  };
}

// ───────────────────────── À vista × parcelado com o dinheiro aplicado ─────────────────────────

/** Parcela de financiamento Price (juros compostos) para `n` parcelas a `i` ao mês. */
export const pricePmt = (pv: number, i: number, n: number) => (n <= 0 ? NaN : i === 0 ? pv / n : (pv * i) / (1 - Math.pow(1 + i, -n)));

/**
 * Compara pagar à vista (com desconto) com parcelar deixando o dinheiro aplicado.
 * Cada parcela é paga por uma "fatia" aplicada hoje que rende até o vencimento (30 dias por mês);
 * o IR regressivo incide só sobre o rendimento de cada fatia, pelo prazo dela. Sem IOF: nenhuma fatia sai antes de 30 dias
 * (a parcela "no ato" é paga com dinheiro que não chega a ser aplicado).
 * Resultado positivo = parcelar sai mais barato, em reais de hoje.
 */
export function cashVsInstallments(p: {
  price: number; discount: number; n: number; installment: number; firstNow: boolean; cdi: number; cdiPct: number; taxFree: boolean;
  /** IPCA anual (decimal) para mostrar a conta em poder de compra de hoje */
  ipca?: number;
}) {
  const n = Math.max(1, Math.round(p.n));
  const cash = p.price * (1 - p.discount);
  const im = toMonthly(cdiPctAnnual(p.cdi, p.cdiPct));
  const netFactor = (m: number) => (m <= 0 ? 1 : 1 + (Math.pow(1 + im, m) - 1) * (1 - (p.taxFree ? ir5Rate() : irRate(m * 30)))); // LCI/LCA comprada hoje: isenta até 2026, 5% a partir de 2027
  const rows = Array.from({ length: n }, (_, k) => {
    const month = k + (p.firstNow ? 0 : 1);
    const need = p.installment / netFactor(month);
    return { k: k + 1, month, need, earned: p.installment - need };
  });
  const pv = rows.reduce((s, r) => s + r.need, 0);
  const earned = rows.reduce((s, r) => s + r.earned, 0);
  const total = p.installment * n;
  const saving = cash - pv;
  const last = rows[rows.length - 1].month;
  // Valor líquido (se resgatado) do dinheiro reservado para a compra, mês a mês, já pagando cada parcela no vencimento
  const pot = Array.from({ length: last + 1 }, (_, t) =>
    rows.filter((r) => r.month > t).reduce((s, r) => s + r.need * netFactor(t), 0) + Math.max(0, saving) * netFactor(t));
  // Juro efetivo embutido no parcelado em relação ao preço à vista (TIR mensal)
  const npv = (r: number) => rows.reduce((s, x) => s + p.installment / Math.pow(1 + r, x.month), 0) - cash;
  let implied = NaN;
  if (npv(-0.5) * npv(1) <= 0) {
    let lo = -0.5, hi = 1;
    for (let it = 0; it < 200; it++) { const mid = (lo + hi) / 2; if (npv(mid) > 0) lo = mid; else hi = mid; }
    implied = (lo + hi) / 2;
  }
  // Rendimento líquido mensal equivalente no prazo médio das parcelas
  const avgM = Math.max(1, Math.round(rows.reduce((s, r) => s + r.month, 0) / n));
  const netMonthly = Math.pow(netFactor(avgM), 1 / avgM) - 1;
  // Inflação: as parcelas são fixas em reais, então pesam menos no bolso a cada mês.
  // (O veredito já usa a taxa da aplicação, que é nominal e embute a inflação; aqui ela aparece separada, em reais de hoje.)
  const pim = toMonthly(Math.max(-0.5, p.ipca ?? 0));
  const deflate = (v: number, m: number) => v / Math.pow(1 + pim, m);
  const pvInflation = rows.reduce((s, r) => s + deflate(p.installment, r.month), 0);
  const realMonthly = (1 + netMonthly) / (1 + pim) - 1;
  return {
    cash, total, pv, earned, saving, savingPct: cash > 0 ? saving / cash : NaN,
    ipcaMonthly: pim, pvInflation, inflationRelief: total - pvInflation, realMonthly,
    futureSavingReal: deflate(saving * netFactor(last), last),
    futureSaving: saving * netFactor(last), lastMonth: last, extraCost: total - cash, implied, netMonthly, grossMonthly: im, rows, pot,
    winner: Math.abs(saving) < 0.5 ? ("empate" as const) : saving > 0 ? ("parcelado" as const) : ("à vista" as const),
  };
}

// ───────────────────────── DCF em dois estágios (FCFF) ─────────────────────────

/** WACC = E/V × Ke + D/V × Kd × (1 − IR). */
export const wacc = (ke: number, kd: number, debtWeight: number, tax: number) => (1 - debtWeight) * ke + debtWeight * kd * (1 - tax);

/**
 * Valor da firma pelo fluxo de caixa livre para a firma: n anos crescendo g1 e perpetuidade crescendo g2 (Gordon).
 * Retorna valor da firma, do acionista, por ação e o peso do valor terminal.
 */
export function dcf2(p: { fcf0: number; g1: number; years: number; g2: number; r: number; netDebt: number; shares: number }) {
  if (p.r <= p.g2 || p.shares <= 0) return null;
  let pv = 0, fcf = p.fcf0;
  const flows: number[] = [];
  for (let t = 1; t <= p.years; t++) {
    fcf *= 1 + p.g1;
    flows.push(fcf);
    pv += fcf / Math.pow(1 + p.r, t);
  }
  const tv = (fcf * (1 + p.g2)) / (p.r - p.g2);
  const pvTv = tv / Math.pow(1 + p.r, p.years);
  const ev = pv + pvTv;
  const equity = ev - p.netDebt;
  return { ev, equity, perShare: equity / p.shares, pvExplicit: pv, pvTv, tvShare: pvTv / ev, flows, exitMultiple: tv / fcf };
}

// ───────────────────────── Monte Carlo de patrimônio ─────────────────────────

/** Gerador pseudoaleatório com semente (resultados estáveis entre renderizações). */
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Simula trajetórias mensais com retornos lognormais (retorno real esperado e volatilidade anuais).
 * Devolve percentis por ano, probabilidade de atingir a meta e de terminar abaixo do total aportado.
 */
/** Fatoração de Cholesky (L·Lᵀ = matriz). null se a matriz de correlação não for positiva definida. */
export function cholesky(m: number[][]): number[][] | null {
  const n = m.length, L = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let sum = m[i][j];
    for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k];
    if (i === j) { if (sum <= 1e-12) return null; L[i][i] = Math.sqrt(sum); } else L[i][j] = sum / L[j][j];
  }
  return L;
}

export type McAsset = { name: string; weight: number; mu: number; vol: number };

/**
 * Monte Carlo do patrimônio. Com `assets` + `corr`, cada classe tem retorno lognormal próprio, os choques são
 * correlacionados por Cholesky e a carteira é rebalanceada todo mês para os pesos informados.
 */
export function monteCarlo(p: { initial: number; monthly: number; years: number; mu: number; vol: number; goal: number; paths?: number; seed?: number; assets?: McAsset[]; corr?: number[][] }) {
  const N = p.paths ?? 2000, months = Math.round(p.years * 12);
  const rnd = mulberry32(p.seed ?? 42);
  const m = Math.log(1 + p.mu) / 12, s = p.vol / Math.sqrt(12);
  const drift = m - (s * s) / 2;
  const multi = p.assets && p.assets.length > 1 && p.corr ? p.assets : null;
  const L = multi ? cholesky(p.corr!) : null;
  if (multi && !L) return null;
  const wSum = multi ? multi.reduce((a, x) => a + x.weight, 0) : 1;
  const am = multi?.map((x) => { const mm = Math.log(1 + x.mu) / 12, ss = x.vol / Math.sqrt(12); return { w: x.weight / wSum, d: mm - (ss * ss) / 2, s: ss }; });
  const normal = () => { const u1 = rnd() || 1e-12, u2 = rnd(); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); };
  const z = multi ? new Array(multi.length).fill(0) : [];
  const step = multi
    ? () => {
      for (let i = 0; i < z.length; i++) z[i] = normal();
      let r = 0;
      for (let i = 0; i < am!.length; i++) {
        let x = 0; for (let j = 0; j <= i; j++) x += L![i][j] * z[j];
        r += am![i].w * (Math.exp(am![i].d + am![i].s * x) - 1);
      }
      return 1 + r;
    }
    : () => Math.exp(drift + s * normal());
  const byYear: number[][] = Array.from({ length: Math.ceil(months / 12) + 1 }, () => []);
  const finals: number[] = [];
  let worstDd: number[] = [];
  for (let k = 0; k < N; k++) {
    let v = p.initial, peak = v, dd = 0;
    byYear[0].push(v);
    for (let t = 1; t <= months; t++) {
      v = v * step() + p.monthly;
      if (v > peak) peak = v;
      dd = Math.max(dd, peak > 0 ? 1 - v / peak : 0);
      if (t % 12 === 0 || t === months) byYear[Math.ceil(t / 12)].push(v);
    }
    finals.push(v);
    worstDd.push(dd);
  }
  const q = (arr: number[], x: number) => { const a = [...arr].sort((a, b) => a - b); return a[Math.min(a.length - 1, Math.max(0, Math.floor(x * (a.length - 1))))]; };
  const invested = p.initial + p.monthly * months;
  worstDd = worstDd.sort((a, b) => a - b);
  return {
    p5: q(finals, 0.05), p10: q(finals, 0.1), p50: q(finals, 0.5), p90: q(finals, 0.9),
    bands: byYear.filter((y) => y.length).map((y) => ({ p10: q(y, 0.1), p50: q(y, 0.5), p90: q(y, 0.9) })),
    probGoal: finals.filter((v) => v >= p.goal).length / N,
    probLoss: finals.filter((v) => v < invested).length / N,
    ddMedian: worstDd[Math.floor(N / 2)],
    invested,
    paths: N,
    /** Convergência: erro padrão da probabilidade e resultado só com a 1ª metade das trajetórias. */
    probSe: Math.sqrt(Math.max(0, (finals.filter((v) => v >= p.goal).length / N) * (1 - finals.filter((v) => v >= p.goal).length / N)) / N),
    halfProbGoal: finals.slice(0, Math.floor(N / 2)).filter((v) => v >= p.goal).length / Math.max(1, Math.floor(N / 2)),
    halfP50: q(finals.slice(0, Math.floor(N / 2)), 0.5),
    /** Retorno real e volatilidade anuais da carteira implícitos nas premissas (aprox. lognormal, rebalanceada). */
    portfolio: multi ? (() => {
      const mus = multi.map((x) => x.mu), vols = multi.map((x) => x.vol), w = multi.map((x) => x.weight / wSum);
      let variance = 0;
      for (let i = 0; i < w.length; i++) for (let j = 0; j < w.length; j++) variance += w[i] * w[j] * vols[i] * vols[j] * p.corr![i][j];
      return { mu: w.reduce((a, x, i) => a + x * mus[i], 0), vol: Math.sqrt(variance) };
    })() : null,
  };
}

// ───────────────────────── Estrutura a termo (Tesouro) ─────────────────────────

/** Taxa a termo entre dois vértices: ((1+r2)^t2 ÷ (1+r1)^t1)^(1/(t2−t1)) − 1. */
export const forwardRate = (r1: number, t1: number, r2: number, t2: number) => Math.pow(Math.pow(1 + r2, t2) / Math.pow(1 + r1, t1), 1 / (t2 - t1)) - 1;
/** Inflação implícita (breakeven) entre um prefixado e um IPCA+ de prazo parecido. */
export const breakeven = (pre: number, real: number) => (1 + pre) / (1 + real) - 1;
