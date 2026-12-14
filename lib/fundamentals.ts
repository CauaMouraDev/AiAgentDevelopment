import { unstable_cache } from "next/cache";
import { loadSnapshot, saveSnapshot } from "./snapshots";
import type { FiiData, StockData } from "./fundamentals-score";

/**
 * Indicadores fundamentalistas reais:
 *  - Ações e FIIs: tabelas públicas do Fundamentus (dados de balanços da CVM)
 *  - Dívida líquida e EBIT de 12 meses: página de detalhes do Fundamentus, por ativo
 *  - Governança: segmento de listagem das empresas na B3
 * Cada tabela fica em cache por algumas horas e guardada no Supabase como reserva se a fonte cair.
 */

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const FUND = "https://www.fundamentus.com.br";

async function fetchText(url: string) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "pt-BR,pt;q=0.9", Referer: `${FUND}/` },
    signal: AbortSignal.timeout(15000), cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const ct = res.headers.get("content-type") ?? "";
  return new TextDecoder(/utf-?8/i.test(ct) ? "utf-8" : "latin1").decode(buf);
}

/** Número no formato do Fundamentus: "1.234,56", "12,3%", "-" */
const num = (s: string): number | null => {
  const t = s.replace(/\s|%/g, "").replace(/\./g, "").replace(",", ".");
  if (!t || t === "-") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
const clean = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
const key = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9/]/g, "");

/** Lê a primeira tabela da página: cabeçalhos + linhas, já como texto. */
function parseTable(html: string) {
  const head = [...(html.match(/<thead[\s\S]*?<\/thead>/i)?.[0] ?? "").matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => key(clean(m[1])));
  const body = html.match(/<tbody[\s\S]*?<\/tbody>/i)?.[0] ?? "";
  const rows = [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => clean(c[1])));
  return { head, rows };
}

async function withReserve<T extends object>(snapKey: string, fn: () => Promise<T>): Promise<{ data: T; restored: boolean }> {
  try {
    const data = await fn();
    await saveSnapshot(snapKey, data);
    return { data, restored: false };
  } catch (err) {
    const snap = await loadSnapshot<T>(snapKey);
    if (snap) return { data: snap, restored: true };
    throw err;
  }
}

async function loadStocks(): Promise<Record<string, StockData>> {
  const { head, rows } = parseTable(await fetchText(`${FUND}/resultado.php`));
  const col = (k: string) => head.indexOf(k);
  const c = {
    papel: col("papel"), cot: col("cotacao"), pl: col("p/l"), pvp: col("p/vp"), psr: col("psr"), dy: col("divyield"),
    evEbit: col("ev/ebit"), evEbitda: col("ev/ebitda"), mEbit: col("mrgebit"), mLiq: col("mrgliq"), liqCorr: col("liqcorr"),
    roic: col("roic"), roe: col("roe"), liq2m: col("liq2meses"), pat: col("patrimliq"), div: Math.max(col("divliq/patrim"), col("divbrut/patrim")), cres: col("crescrec5a"),
  };
  if (c.papel < 0 || c.pl < 0 || rows.length < 100) throw new Error("Tabela de ações em formato inesperado");
  const at = (r: string[], i: number) => (i >= 0 ? num(r[i] ?? "") : null);
  const out: Record<string, StockData> = {};
  for (const r of rows) {
    const t = (r[c.papel] ?? "").toUpperCase();
    if (!/^[A-Z]{4}\d{1,2}$/.test(t)) continue;
    out[t] = {
      ticker: t, price: at(r, c.cot), pl: at(r, c.pl), pvp: at(r, c.pvp), psr: at(r, c.psr), dy: at(r, c.dy), evEbit: at(r, c.evEbit), evEbitda: at(r, c.evEbitda),
      mEbit: at(r, c.mEbit), mLiq: at(r, c.mLiq), liqCorr: at(r, c.liqCorr), roic: at(r, c.roic), roe: at(r, c.roe), liq2m: at(r, c.liq2m),
      patrimonio: at(r, c.pat), divPat: at(r, c.div), cresRec5: at(r, c.cres),
    };
  }
  return out;
}

async function loadFiis(): Promise<Record<string, FiiData>> {
  const { head, rows } = parseTable(await fetchText(`${FUND}/fii_resultado.php`));
  const col = (k: string) => head.indexOf(k);
  const c = {
    papel: col("papel"), seg: col("segmento"), cot: col("cotacao"), ffo: col("ffoyield"), dy: col("dividendyield"), pvp: col("p/vp"), mcap: col("valordemercado"),
    liq: col("liquidez"), imov: col("qtddeimoveis"), pm2: col("precodom2"), am2: col("aluguelporm2"), cap: col("caprate"), vac: col("vacanciamedia"),
  };
  if (c.papel < 0 || c.pvp < 0 || rows.length < 50) throw new Error("Tabela de FIIs em formato inesperado");
  const at = (r: string[], i: number) => (i >= 0 ? num(r[i] ?? "") : null);
  const out: Record<string, FiiData> = {};
  for (const r of rows) {
    const t = (r[c.papel] ?? "").toUpperCase();
    if (!/^[A-Z]{4}\d{2}B?$/.test(t)) continue;
    out[t] = {
      ticker: t, segmento: c.seg >= 0 ? r[c.seg] || null : null, price: at(r, c.cot), ffoYield: at(r, c.ffo), dy: at(r, c.dy), pvp: at(r, c.pvp),
      marketCap: at(r, c.mcap), liquidity: at(r, c.liq), imoveis: at(r, c.imov), precoM2: at(r, c.pm2), aluguelM2: at(r, c.am2), capRate: at(r, c.cap), vacancia: at(r, c.vac),
    };
  }
  return out;
}

/** Segmento de governança por raiz de código (PETR → N2). */
async function loadGovernance(): Promise<Record<string, { segment: string; name: string }>> {
  const base = "https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetInitialCompanies/";
  const out: Record<string, { segment: string; name: string }> = {};
  const SIZE = 120; // a B3 limita o tamanho da página a 120
  const getPage = async (page: number) => {
    const q = Buffer.from(JSON.stringify({ language: "pt-br", pageNumber: page, pageSize: SIZE })).toString("base64");
    const res = await fetch(base + q, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(15000), cache: "no-store" });
    if (!res.ok) throw new Error(`B3 HTTP ${res.status}`);
    const json = (await res.json()) as { page?: { totalPages?: number }; results?: Array<Record<string, string>> };
    for (const r of json.results ?? []) {
      const root = (r.issuingCompany ?? "").toUpperCase();
      if (!root) continue;
      out[root] = { segment: segCode([r.market, r.segment, r.segmentEng].filter(Boolean).join(" ")), name: r.tradingName ?? r.companyName ?? "" };
    }
    return json.page?.totalPages ?? 1;
  };
  const total = Math.min(40, await getPage(1));
  for (let start = 2; start <= total; start += 10) {
    await Promise.all(Array.from({ length: Math.min(10, total - start + 1) }, (_, i) => getPage(start + i)));
  }
  if (Object.keys(out).length < 100) throw new Error("Lista de empresas da B3 incompleta");
  return out;
}

function segCode(raw: string) {
  const t = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  if (/NOVO MERCADO|\bNM\b/.test(t)) return "NM";
  if (/MAIS NIVEL 2|\bM2\b/.test(t)) return "M2";
  if (/BOVESPA MAIS|\bMA\b/.test(t)) return "MA";
  if (/NIVEL 2|\bN2\b|LEVEL 2/.test(t)) return "N2";
  if (/NIVEL 1|\bN1\b|LEVEL 1/.test(t)) return "N1";
  return "TRAD";
}

/** Dívida líquida, EBIT de 12 meses, setor e nome (página de detalhes). */
async function loadDetail(ticker: string) {
  const html = await fetchText(`${FUND}/detalhes.php?papel=${encodeURIComponent(ticker)}`);
  const tokens = html.replace(/<script[\s\S]*?<\/script>/gi, "").split(/<[^>]+>/).map((s) => s.replace(/&nbsp;/g, " ").trim()).filter(Boolean);
  const after = (label: string) => { const i = tokens.findIndex((t) => t === label); return i >= 0 ? tokens[i + 1] : undefined; };
  const dl = after("Dív. Líquida"), ebit = after("EBIT");
  return {
    divLiq: dl ? num(dl) : null, ebit12m: ebit ? num(ebit) : null,
    sector: after("Setor") ?? null, name: after("Empresa") ?? null,
  };
}

const cachedStocks = unstable_cache(() => withReserve("fund:acoes", loadStocks), ["fund-acoes-v2"], { revalidate: 6 * 3600 });
const cachedFiis = unstable_cache(() => withReserve("fund:fiis", loadFiis), ["fund-fiis-v1"], { revalidate: 6 * 3600 });
const cachedGov = unstable_cache(() => withReserve("b3:governanca", loadGovernance), ["b3-gov-v3"], { revalidate: 24 * 3600 });
const cachedDetail = (t: string) => unstable_cache(() => withReserve(`fund:det:${t}`, () => loadDetail(t)), ["fund-det-v1", t], { revalidate: 12 * 3600 })();

/** Tabela de ações do Fundamentus (cache de 6 h), para P/L e LPA do último balanço. */
export async function getStockTable() {
  return (await cachedStocks()).data;
}

export type FundamentalsResponse = {
  stocks: Record<string, StockData>;
  fiis: Record<string, FiiData>;
  unknown: string[];
  sources: Array<{ id: string; label: string; url: string; ok: boolean; restored?: boolean; error?: string }>;
  asOf: string;
};

export async function getFundamentals(tickers: string[]): Promise<FundamentalsResponse> {
  const [st, fi, gov] = await Promise.allSettled([cachedStocks(), cachedFiis(), cachedGov()]);
  const stocksAll = st.status === "fulfilled" ? st.value.data : {};
  const fiisAll = fi.status === "fulfilled" ? fi.value.data : {};
  const govAll = gov.status === "fulfilled" ? gov.value.data : {};
  const stocks: Record<string, StockData> = {}, fiis: Record<string, FiiData> = {}, unknown: string[] = [];
  for (const t of tickers) {
    if (fiisAll[t]) fiis[t] = fiisAll[t];
    else if (stocksAll[t]) stocks[t] = { ...stocksAll[t], segment: govAll[t.slice(0, 4)]?.segment ?? null, name: govAll[t.slice(0, 4)]?.name ?? null };
    else unknown.push(t);
  }
  // Detalhes do balanço só para as ações da carteira (no máximo 25, 5 de cada vez)
  const list = Object.keys(stocks).slice(0, 25);
  for (let i = 0; i < list.length; i += 5) {
    const got = await Promise.allSettled(list.slice(i, i + 5).map((t) => cachedDetail(t)));
    got.forEach((g, j) => {
      if (g.status !== "fulfilled") return;
      const t = list[i + j];
      stocks[t] = { ...stocks[t], divLiq: g.value.data.divLiq, ebit12m: g.value.data.ebit12m, sector: g.value.data.sector ?? stocks[t].sector, name: stocks[t].name || g.value.data.name };
    });
  }
  const src = (id: string, label: string, url: string, r: PromiseSettledResult<{ restored: boolean }>) =>
    r.status === "fulfilled" ? { id, label, url, ok: true, restored: r.value.restored } : { id, label, url, ok: false, error: r.reason instanceof Error ? r.reason.message : String(r.reason) };
  return {
    stocks, fiis, unknown,
    sources: [
      src("acoes", "Fundamentus · indicadores de ações (balanços da CVM)", `${FUND}/resultado.php`, st),
      src("fiis", "Fundamentus · indicadores de FIIs", `${FUND}/fii_resultado.php`, fi),
      src("gov", "B3 · segmentos de listagem (governança)", "https://www.b3.com.br/pt_br/produtos-e-servicos/negociacao/renda-variavel/empresas-listadas.htm", gov),
    ],
    asOf: new Date().toISOString(),
  };
}
