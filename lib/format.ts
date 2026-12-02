const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brlCompact = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });
const dec = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtBRL = (v: number | null | undefined) => (v === null || v === undefined ? "—" : brl.format(v));
export const fmtBRLCompact = (v: number | null | undefined) => (v === null || v === undefined ? "—" : brlCompact.format(v));
export const fmtNum = (v: number | null | undefined) => (v === null || v === undefined ? "—" : dec.format(v));
export const fmtPct = (v: number | null | undefined, signed = false) =>
  v === null || v === undefined ? "—" : `${signed && v > 0 ? "+" : ""}${dec.format(v)}%`;
export const trendClass = (v: number | null | undefined) => (v === null || v === undefined ? "" : v > 0 ? "up" : v < 0 ? "down" : "");
export const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(iso)) : "—";
