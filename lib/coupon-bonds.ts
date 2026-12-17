/**
 * Fluxos datados de títulos do Tesouro que pagam antes do vencimento:
 *  - Prefixado com Juros Semestrais (NTN-F): cupom de 10% a.a. → (1,10)^½ − 1 = 4,88088% por semestre sobre R$ 1.000.
 *  - IPCA+ com Juros Semestrais (NTN-B): cupom de 6% a.a. → (1,06)^½ − 1 = 2,95630% por semestre sobre o VNA.
 *  - Renda+ (240 pagamentos mensais) e Educa+ (60), iguais em termos reais (corrigidos pelo IPCA).
 * Datas: os cupons caem a cada 6 meses contados para trás a partir do vencimento; pagamentos em dia não útil
 * vão para o próximo dia útil. Preço pela convenção do Tesouro: fluxo ÷ (1 + taxa)^(DU/252).
 *
 * IR (estimativa): cada fluxo é tratado como um lote com custo igual ao seu valor presente na compra;
 * o imposto incide sobre (valor recebido − custo do lote) pela tabela regressiva do prazo desde a compra.
 * A apuração oficial do agente de custódia pode diferir. Taxa de custódia da B3 não incluída.
 */
import { addMonthsYmd, businessDaysBetween, calendarDaysBetween, nextBusinessDay } from "./calendar";
import { irRate, netYield } from "./finance";

export type CouponKind = "NTN-F" | "NTN-B" | "RENDA" | "EDUCA";
export const COUPON_SEMI = { "NTN-F": Math.sqrt(1.1) - 1, "NTN-B": Math.sqrt(1.06) - 1 } as const;
export const MONTHLY_PAYMENTS = { RENDA: 240, EDUCA: 60 } as const;

export function kindOf(name: string): CouponKind | null {
  if (/renda\+/i.test(name)) return "RENDA";
  if (/educa\+/i.test(name)) return "EDUCA";
  if (/juros semestrais/i.test(name)) return /ipca/i.test(name) ? "NTN-B" : /prefixado/i.test(name) ? "NTN-F" : null;
  return null;
}

/**
 * Datas contratuais dos fluxos posteriores a `start`, em ordem. Renda+ e Educa+: o vencimento é a última
 * parcela (15/12); as parcelas começam em 15/01 do ano em que a série de 240 ou 60 meses fecha no vencimento.
 * (As duas fontes do Tesouro nomeiam esses títulos de jeitos diferentes, mas ambas publicam esse vencimento final.)
 */
export function scheduleOf(kind: CouponKind, maturity: string, start: string): string[] {
  const out: string[] = [];
  if (kind === "RENDA" || kind === "EDUCA") {
    const y = Number(maturity.slice(0, 4)) - MONTHLY_PAYMENTS[kind] / 12 + 1;
    const first = `${y}-01-15`;
    for (let k = 0; k < MONTHLY_PAYMENTS[kind]; k++) { const d = addMonthsYmd(first, k); if (d > start) out.push(d); }
    return out;
  }
  for (let k = 0; ; k++) { const d = addMonthsYmd(maturity, -6 * k); if (d <= start) break; out.unshift(d); }
  return out;
}

export type CouponRow = {
  date: string; paid: string; du: number; days: number; kind: "cupom" | "cupom + principal" | "parcela";
  gross: number; cost: number; ir: number; net: number; reinvested: number;
};

export function simulateCouponBond(p: {
  kind: CouponKind; start: string; maturity: string; amount: number;
  /** Taxa do título (real para IPCA+, nominal para prefixado), fração ao ano. */
  rate: number;
  /** IPCA projetado (fração ao ano), constante. */
  ipca: number;
  /** Taxa anual bruta em que os pagamentos são reaplicados até o último fluxo (tributada pela tabela regressiva). null = não reaplicar. */
  reinvest: number | null;
}) {
  const dates = scheduleOf(p.kind, p.maturity, p.start);
  if (!dates.length || p.amount <= 0) return null;
  const linked = p.kind !== "NTN-F";
  const unit = (i: number) => (p.kind === "RENDA" || p.kind === "EDUCA" ? 1 : COUPON_SEMI[p.kind] + (i === dates.length - 1 ? 1 : 0));
  const legs = dates.map((date, i) => {
    const paid = nextBusinessDay(date);
    const du = businessDaysBetween(p.start, paid), days = calendarDaysBetween(p.start, paid);
    return { date, paid, du, days, cf: unit(i), disc: Math.pow(1 + p.rate, -du / 252), infl: linked ? Math.pow(1 + p.ipca, du / 252) : 1 };
  });
  const pu = legs.reduce((s, l) => s + l.cf * l.disc, 0);
  const q = p.amount / pu; // "quantidade" em unidades de valor nominal/VNA de hoje
  const end = legs[legs.length - 1];
  const rows: CouponRow[] = legs.map((l, i) => {
    const gross = q * l.cf * l.infl;
    const cost = q * l.cf * l.disc;
    const gain = gross - cost;
    const ir = Math.max(0, gain) * irRate(l.days);
    const net = gross - ir;
    let reinvested = net;
    if (p.reinvest !== null && l.paid < end.paid) {
      const du2 = businessDaysBetween(l.paid, end.paid), d2 = calendarDaysBetween(l.paid, end.paid);
      const g2 = Math.pow(1 + p.reinvest, du2 / 252) - 1;
      reinvested = net * (1 + netYield(g2, d2).net);
    }
    const kind = p.kind === "RENDA" || p.kind === "EDUCA" ? "parcela" : i === legs.length - 1 ? "cupom + principal" : "cupom";
    return { date: l.date, paid: l.paid, du: l.du, days: l.days, kind, gross, cost, ir, net, reinvested } as CouponRow;
  });
  const sum = (k: keyof CouponRow) => rows.reduce((s, r) => s + (r[k] as number), 0);
  const finalValue = p.reinvest === null ? sum("net") : sum("reinvested");
  const years = end.days / 365;
  // Título equivalente sem cupom (mesma taxa e prazo, IR só no fim) — não existe para Renda+/Educa+
  const zero = p.kind === "NTN-F" || p.kind === "NTN-B"
    ? (() => { const g = p.amount * (Math.pow(1 + p.rate, end.du / 252) * end.infl - 1); return p.amount + g - Math.max(0, g) * irRate(end.days); })()
    : null;
  return {
    rows, pu, end: end.paid, years, grossTotal: sum("gross"), irTotal: sum("ir"), netTotal: sum("net"), finalValue,
    cagr: years > 0 ? Math.pow(finalValue / p.amount, 1 / years) - 1 : NaN, zero,
  };
}
