const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const oneDec = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const dec = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtBRL = (v: number | null | undefined, digits = 2) =>
  v === null || v === undefined ? "—" : digits === 2 ? brl.format(v) : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: digits, maximumFractionDigits: digits });
/**
 * "R$ 1,2 mi", "R$ 50 mil". Feito à mão porque a notação compacta do Intl
 * sai diferente no Node e nos navegadores (ex.: "50,0 mil" x "50 mil"), o que quebra a hidratação.
 */
export const fmtCompact = (v: number | null | undefined) => {
  if (v === null || v === undefined) return "—";
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  const units: Array<[number, string]> = [[1e12, "tri"], [1e9, "bi"], [1e6, "mi"], [1e3, "mil"]];
  for (const [n, label] of units) if (abs >= n) return `${sign}${oneDec.format(abs / n)}\u00a0${label}`;
  return `${sign}${oneDec.format(abs)}`;
};
export const fmtBRLCompact = (v: number | null | undefined) => {
  if (v === null || v === undefined) return "—";
  const c = fmtCompact(Math.abs(v));
  return `${v < 0 ? "-" : ""}R$\u00a0${c}`;
};
/**
 * Cotação com a precisão da fonte: centavos para preços acima de R$ 1; abaixo disso, até 8 casas
 * (criptos e moedas baratas). Nunca abrevia ("mil", "mi").
 */
export const fmtQuote = (v: number | null | undefined) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const d = a >= 1 ? 2 : a >= 0.01 ? 4 : 8;
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: d, maximumFractionDigits: d });
};
/** Pontos de índice com 2 casas (ex.: Ibovespa). */
export const fmtPts = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${dec.format(v)} pts`);
export const fmtNum = (v: number | null | undefined, digits?: number) =>
  v === null || v === undefined ? "—" : digits == null ? dec.format(v) : v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const fmtPct = (v: number | null | undefined, signed = false) =>
  v === null || v === undefined ? "—" : `${signed && v > 0 ? "+" : ""}${dec.format(v)}%`;
export const trendClass = (v: number | null | undefined) => (v === null || v === undefined ? "" : v > 0 ? "up" : v < 0 ? "down" : "");
export const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(iso)) : "—";
