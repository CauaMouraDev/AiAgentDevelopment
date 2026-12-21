import { businessDaysBetween } from "./calendar";
import { getJson, getLiveQuotes } from "./market";

/**
 * Dados públicos do serviço de cotações da B3 (cotacao.b3.com.br), o mesmo que alimenta o site da bolsa.
 * Como todo dado gratuito da B3, vem com atraso de 15 minutos. Hora de referência: a que a própria B3 informa.
 */
const B3 = "https://cotacao.b3.com.br/mds/api/v1";

/** "2026-12-21 11:38:47" (horário de Brasília) → ISO com fuso */
export const b3Time = (s: unknown) => {
  const m = typeof s === "string" ? s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/) : null;
  return m ? `${m[1]}T${m[2].length === 5 ? `${m[2]}:00` : m[2]}-03:00` : null;
};
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export type IfixQuote = { value: number; changePct: number | null; open: number | null; min: number | null; max: number | null; time: string; source: string };

export function parseIfix(json: unknown): IfixQuote | null {
  const j = json as { Msg?: { dtTm?: string }; Trad?: Array<{ scty?: { symb?: string; SctyQtn?: Record<string, unknown> } }> };
  const t = j?.Trad?.find((x) => x.scty?.symb === "IFIX")?.scty?.SctyQtn;
  const value = num(t?.curPrc), time = b3Time(j?.Msg?.dtTm);
  if (!t || value == null || value <= 0 || !time) return null;
  return { value, changePct: num(t.prcFlcn), open: num(t.opngPric), min: num(t.minPric), max: num(t.maxPric), time, source: "B3" };
}

/** IFIX na B3; se a B3 falhar, o mesmo índice via Yahoo Finance (IFIX.SA). */
export async function getIfix(): Promise<IfixQuote | null> {
  try {
    const q = parseIfix(await getJson(`${B3}/InstrumentQuotation/IFIX`, 15));
    if (q) return q;
  } catch { /* tenta a reserva */ }
  const y = (await getLiveQuotes(["IFIX.SA"], 15).catch(() => ({})) as Record<string, { price: number; changePercent: number | null; time: string }>)["IFIX.SA"];
  return y ? { value: y.price, changePct: y.changePercent, open: null, min: null, max: null, time: y.time, source: "B3 via Yahoo Finance" } : null;
}

export type Di1Contract = {
  symb: string; // ex.: DI1F28
  maturity: string; // aaaa-mm-dd (1º dia útil do mês de vencimento)
  du: number; // dias úteis até o vencimento
  rate: number; // taxa % a.a. (último negócio; sem negócio no dia, o ajuste anterior)
  traded: boolean; // true = houve negócio hoje
  prevAdj: number | null; // taxa do ajuste do pregão anterior
  min: number | null; max: number | null;
  openInterest: number | null; // contratos em aberto
  volume: number | null; // contratos negociados hoje
};
export type Di1Curve = { time: string; contracts: Di1Contract[] };

const MONTH = "FGHJKMNQUVXZ";

export function parseDi1(json: unknown, today: string): Di1Curve | null {
  const j = json as { Msg?: { dtTm?: string }; Scty?: Array<Record<string, unknown>> };
  const time = b3Time(j?.Msg?.dtTm);
  if (!time || !Array.isArray(j?.Scty)) return null;
  const out: Di1Contract[] = [];
  for (const s of j.Scty) {
    const symb = String(s.symb ?? "");
    const m = symb.match(/^DI1([FGHJKMNQUVXZ])(\d{2})$/);
    const q = (s.SctyQtn ?? {}) as Record<string, unknown>;
    const sum = ((s.asset as { AsstSummry?: Record<string, unknown> } | undefined)?.AsstSummry ?? {}) as Record<string, unknown>;
    const mat = typeof sum.mtrtyCode === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sum.mtrtyCode) ? sum.mtrtyCode
      : m ? `20${m[2]}-${String(MONTH.indexOf(m[1]) + 1).padStart(2, "0")}-01` : null;
    if (!m || !mat || mat <= today) continue;
    const last = num(q.curPrc), prevAdj = num(q.prvsDayAdjstmntPric);
    const volume = num(sum.traddCtrctsQty);
    const traded = last != null && last > 0 && (volume ?? 1) > 0;
    const rate = traded ? last! : prevAdj;
    if (rate == null || rate <= 0 || rate > 100) continue;
    out.push({ symb, maturity: mat, du: businessDaysBetween(today, mat), rate, traded, prevAdj, min: num(q.minPric), max: num(q.maxPric), openInterest: num(sum.opnCtrcts), volume });
  }
  out.sort((a, b) => a.maturity.localeCompare(b.maturity));
  return out.length >= 3 ? { time, contracts: out } : null;
}

const todaySp = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

/** Curva de DI futuro (contratos DI1) com as taxas do pregão, atraso de 15 min. */
export async function getDi1Curve(): Promise<Di1Curve | null> {
  try { return parseDi1(await getJson(`${B3}/DerivativeQuotation/DI1`, 15), todaySp()); } catch { return null; }
}

/** Contratos líquidos para a curva: os de janeiro (os mais negociados) e os três primeiros vencimentos. */
export function liquidVertices(c: Di1Contract[]) {
  return c.filter((x, i) => i < 3 || (x.symb[3] === "F" && (x.openInterest ?? 0) >= 1000));
}

/** Primeiro contrato de janeiro com pelo menos 200 dias úteis: a referência usual de "juro de cerca de 1 ano". */
export function benchmarkDi(c: Di1Contract[]) {
  return c.find((x) => x.symb[3] === "F" && x.du >= 200) ?? c.find((x) => x.du >= 252) ?? null;
}
