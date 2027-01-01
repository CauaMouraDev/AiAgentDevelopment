/**
 * À vista × parcelado com datas reais: cada parcela vence numa data do calendário
 * (ajustada para o próximo dia útil), o dinheiro reservado rende por dias úteis
 * (convenção ANBIMA, 252 dias/ano) e paga IOF e IR pelo prazo em dias corridos de
 * cada resgate.
 *
 * Estratégia A — paga à vista hoje (com desconto).
 * Estratégia B — paga a entrada hoje, aplica o resto e resgata cada parcela no vencimento.
 */
import { addMonthsYmd, businessDaysBetween, calendarDaysBetween, nextBusinessDay } from "./calendar";
import { cdiGross, netYield } from "./finance";

export type DatedInput = {
  /** Data da compra (AAAA-MM-DD, fuso de São Paulo). */
  start: string;
  price: number;
  /** Desconto à vista (fração). */
  discount: number;
  /** Entrada paga no ato no parcelado (R$). */
  down: number;
  n: number;
  /** Valor de cada parcela (R$). */
  installment: number;
  /** Vencimento da 1ª parcela (AAAA-MM-DD). As seguintes vencem no mesmo dia dos meses seguintes. */
  firstDue: string;
  /** Cashback do cartão no parcelado (fração do total parcelado), creditado na 1ª fatura. */
  cashback?: number;
  /** CDI anual (fração) e % do CDI da aplicação (1 = 100%). */
  cdi: number;
  cdiPct: number;
  /** Alíquota fixa de IR (0 = isento; 0,05 = LCI/LCA emitida ou integralizada a partir de 2027). Ausente = tabela regressiva. */
  irFixed?: number;
  /** Aplica IOF regressivo em resgates com menos de 30 dias (não se aplica a LCI/LCA). */
  iof?: boolean;
};

export type DatedRow = {
  k: number; label: string; due: string; paid: string; days: number; du: number;
  payment: number; reserve: number; gross: number; iof: number; ir: number; net: number;
  /** Saldo da estratégia B logo após pagar esta parcela (valor líquido se tudo fosse resgatado). */
  balanceAfter: number;
};

/** Fator líquido de R$ 1 aplicado em `start` e resgatado em `end`. */
export function netFactorBetween(start: string, end: string, cdi: number, cdiPct: number, irFixed?: number, iof = true) {
  const days = calendarDaysBetween(start, end);
  if (days <= 0) return { factor: 1, days: 0, du: 0, gross: 0, iof: 0, ir: 0 };
  const du = businessDaysBetween(start, end);
  const g = cdiGross(cdi, cdiPct, du);
  const t = netYield(g, days, irFixed, iof);
  return { factor: 1 + t.net, days, du, gross: g, iof: t.iof, ir: t.ir };
}

export function cashVsInstallmentsDated(p: DatedInput) {
  const n = Math.max(1, Math.round(p.n));
  const cash = p.price * (1 - p.discount);
  const cb = Math.max(0, p.cashback ?? 0) * p.installment * n;
  const flows: Array<{ k: number; label: string; due: string; paid: string; payment: number }> = [];
  if (p.down > 0) flows.push({ k: 0, label: "Entrada", due: p.start, paid: p.start, payment: p.down });
  for (let k = 0; k < n; k++) {
    const due = addMonthsYmd(p.firstDue, k);
    const paid = nextBusinessDay(due);
    flows.push({ k: k + 1, label: `${k + 1}ª parcela`, due, paid, payment: Math.max(0, p.installment - (k === 0 ? cb : 0)) });
  }
  const nf = (end: string) => netFactorBetween(p.start, end, p.cdi, p.cdiPct, p.irFixed, p.iof ?? true);
  const lots = flows.map((f) => {
    const x = nf(f.paid);
    const reserve = f.payment / x.factor;
    return { ...f, reserve, days: x.days, du: x.du, gross: reserve * x.gross, iof: reserve * x.iof, ir: reserve * x.ir, net: f.payment - reserve };
  });
  const pv = lots.reduce((s, l) => s + l.reserve, 0);
  const saving = cash - pv;
  const last = lots[lots.length - 1].paid;
  const rows: DatedRow[] = lots.map((l) => {
    // Depois de pagar esta parcela: lotes ainda aplicados + sobra, avaliados (líquidos) nesta data
    const rest = lots.filter((o) => o.paid > l.paid || (o.paid === l.paid && o.k > l.k)).reduce((s, o) => s + o.reserve, 0);
    const balanceAfter = (rest + Math.max(0, saving)) * nf(l.paid).factor;
    return { ...l, balanceAfter };
  });
  const finalSurplus = saving * nf(last).factor;

  // CDI de equilíbrio: a taxa anual em que reservar o dinheiro custa o mesmo que pagar à vista
  const pvAt = (cdi: number) => flows.reduce((s, f) => s + f.payment / netFactorBetween(p.start, f.paid, cdi, p.cdiPct, p.irFixed, p.iof ?? true).factor, 0);
  let breakevenCdi = NaN;
  const f0 = pvAt(0) - cash, f1 = pvAt(2) - cash;
  if (f0 * f1 <= 0) {
    let lo = 0, hi = 2;
    for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (pvAt(mid) - cash > 0) lo = mid; else hi = mid; }
    breakevenCdi = (lo + hi) / 2;
  }
  return {
    cash, pv, saving, total: p.down + p.installment * n, cashback: cb, finalSurplus, lastDate: last, rows, breakevenCdi,
    earned: rows.reduce((s, r) => s + r.net, 0),
    winner: Math.abs(saving) < 0.5 ? ("empate" as const) : saving > 0 ? ("parcelado" as const) : ("à vista" as const),
  };
}
