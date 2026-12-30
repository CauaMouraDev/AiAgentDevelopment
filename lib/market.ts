/**
 * Camada de dados de mercado.
 *
 * Fontes públicas:
 *  - Banco Central do Brasil (SGS e PTAX): Selic, CDI, IPCA, poupança, dólar oficial
 *  - Yahoo Finance: câmbio à vista em tempo real; ações e índices da B3 (atraso de 15 min exigido pela bolsa)
 *  - brapi.dev: lista de ativos da B3 (mapa e termômetro) e reserva de cotações
 *  - CoinGecko: cotações de criptoativos em BRL
 *
 * Regra de ouro (mesma do FinAgent AI): nunca inventar números.
 * Toda função devolve `ok: false` com o motivo quando o dado não está disponível.
 */

import { cache } from "react";
import { loadSnapshot, restoredAt, saveSnapshot } from "./snapshots";

export type Result<T> =
  | { ok: true; data: T; source: string; fetchedAt: string }
  | { ok: false; error: string; source: string };

const TIMEOUT_MS = 8000;
// Algumas fontes públicas (Banco Central) recusam requisições sem identificação do cliente
const UA = "Mozilla/5.0 (compatible; Monixing/1.0; +https://monixing.vercel.app)";

async function fetchOnce(url: string, revalidateSeconds: number, headers?: Record<string, string>) {
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": UA, ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    next: { revalidate: revalidateSeconds },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  // O BCB às vezes responde 200 com uma página HTML de erro
  if (!type.includes("json")) throw new Error(`Resposta inesperada (${type.split(";")[0] || "sem tipo"})`);
  return res.json();
}

/**
 * Busca JSON com até 3 tentativas (fontes públicas oscilam). A cada sucesso guarda a resposta no Supabase;
 * se todas as tentativas falharem, devolve a última resposta real guardada (ver restoredAt).
 */
export async function getJson(url: string, revalidateSeconds: number, headers?: Record<string, string>) {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const json = await fetchOnce(url, revalidateSeconds, headers);
      await saveSnapshot(url, json);
      return json;
    } catch (err) {
      last = err;
      const m = errorMessage(err);
      if (/HTTP 4\d\d/.test(m) && !m.includes("429")) break; // erro do pedido (cota, token): repetir não ajuda
      if (i < 2) await new Promise((r) => setTimeout(r, 350 * (i + 1)));
    }
  }
  const snap = await loadSnapshot(url);
  if (snap) return snap;
  throw last;
}

/** Data real da informação: a hora da busca, ou de quando a resposta guardada foi obtida. */
const stamp = (...bodies: unknown[]) => bodies.map(restoredAt).find(Boolean) ?? new Date().toISOString();

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}

/* ------------------------------------------------------------------ */
/* Cotações ao vivo (Yahoo Finance): câmbio em tempo real; B3 com o    */
/* atraso de 15 minutos que a bolsa exige para dados gratuitos         */
/* ------------------------------------------------------------------ */

export type LiveQuote = {
  symbol: string; // como pedido (ex.: PETR4, USDBRL=X, ^BVSP)
  name: string | null;
  price: number;
  prevClose: number | null;
  changePercent: number | null;
  time: string; // ISO do último negócio
  dayHigh: number | null;
  dayLow: number | null;
  w52High: number | null;
  w52Low: number | null;
};

/** Ticker da B3 → símbolo do Yahoo (PETR4 → PETR4.SA); índices, moedas e futuros passam direto. */
export const yahooSymbol = (t: string) => (/^[A-Z]{4}\d{1,2}$/.test(t) ? `${t}.SA` : t);

/** Várias cotações em uma chamada (até 20 por lote), com 30 s de cache. */
export async function getLiveQuotes(symbols: string[], revalidateSeconds = 30): Promise<Record<string, LiveQuote>> {
  const uniq = [...new Set(symbols)];
  const out: Record<string, LiveQuote> = {};
  const batches: string[][] = [];
  for (let i = 0; i < uniq.length; i += 20) batches.push(uniq.slice(i, i + 20));
  await Promise.all(batches.map(async (batch) => {
    const ys = batch.map(yahooSymbol);
    for (const host of ["query1", "query2"]) {
      try {
        const res = await fetch(`https://${host}.finance.yahoo.com/v7/finance/spark?symbols=${ys.map(encodeURIComponent).join(",")}&range=1d&interval=5m`, {
          headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" },
          signal: AbortSignal.timeout(TIMEOUT_MS),
          next: { revalidate: revalidateSeconds },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { spark?: { result?: Array<{ symbol: string; response?: Array<{ meta?: Record<string, unknown> }> }> } };
        for (const r of json.spark?.result ?? []) {
          const m = r.response?.[0]?.meta ?? {};
          const price = num(m.regularMarketPrice), t = num(m.regularMarketTime);
          if (price === null || t === null) continue;
          const prev = num(m.chartPreviousClose) ?? num(m.previousClose);
          const asked = batch[ys.indexOf(r.symbol)] ?? r.symbol;
          out[asked] = {
            symbol: asked, name: str(m.longName) ?? str(m.shortName), price, prevClose: prev,
            changePercent: num(m.regularMarketChangePercent) ?? (prev ? (price / prev - 1) * 100 : null),
            time: new Date(t * 1000).toISOString(),
            dayHigh: num(m.regularMarketDayHigh), dayLow: num(m.regularMarketDayLow), w52High: num(m.fiftyTwoWeekHigh), w52Low: num(m.fiftyTwoWeekLow),
          };
        }
        break;
      } catch { /* tenta o outro servidor */ }
    }
  }));
  return out;
}

export type SpotDollar = { price: number; changePercent: number | null; time: string; ptax: { value: number; time: string; kind: string } | null; source: string };

/** PTAX do dia (boletins de abertura, intermediários e fechamento do Banco Central). */
async function getPtaxToday(): Promise<SpotDollar["ptax"]> {
  const d = new Date(Date.now() - 3 * 3600e3);
  const end = `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}-${d.getUTCFullYear()}`;
  const s0 = new Date(d.getTime() - 6 * 86400e3);
  const start = `${String(s0.getUTCMonth() + 1).padStart(2, "0")}-${String(s0.getUTCDate()).padStart(2, "0")}-${s0.getUTCFullYear()}`;
  try {
    const json = (await fetchOnce(`https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?@moeda='USD'&@dataInicial='${start}'&@dataFinalCotacao='${end}'&$format=json`, 10 * 60)) as {
      value?: Array<{ cotacaoVenda: number; dataHoraCotacao: string; tipoBoletim: string }>;
    };
    const last = json.value?.at(-1);
    if (!last) return null;
    return { value: last.cotacaoVenda, time: last.dataHoraCotacao.replace(" ", "T").slice(0, 19) + "-03:00", kind: last.tipoBoletim };
  } catch { return null; }
}

/** Dólar comercial agora: USD/BRL à vista (Yahoo Finance, atualizado a cada minuto) e a PTAX mais recente do BCB. */
export async function getSpotDollar(revalidateSeconds = 30): Promise<Result<SpotDollar>> {
  const source = "USD/BRL à vista: Yahoo Finance · PTAX: Banco Central";
  const [live, ptax] = await Promise.all([getLiveQuotes(["USDBRL=X"], revalidateSeconds).catch(() => ({} as Record<string, LiveQuote>)), getPtaxToday()]);
  const q = live["USDBRL=X"];
  if (q) {
    const data = { price: q.price, changePercent: q.changePercent, time: q.time, ptax, source };
    await saveSnapshot("live:usdbrl", data);
    return { ok: true, data, source, fetchedAt: new Date().toISOString() };
  }
  if (ptax) return { ok: true, data: { price: ptax.value, changePercent: null, time: ptax.time, ptax, source: "PTAX · Banco Central" }, source: "PTAX · Banco Central", fetchedAt: new Date().toISOString() };
  const snap = await loadSnapshot<SpotDollar>("live:usdbrl");
  if (snap) return { ok: true, data: snap, source, fetchedAt: restoredAt(snap) ?? new Date().toISOString() };
  return { ok: false, error: "Cotação do dólar indisponível agora", source };
}

/* ------------------------------------------------------------------ */
/* Banco Central (SGS)                                                 */
/* ------------------------------------------------------------------ */

const SGS_SERIES = {
  selic: { code: 432, label: "Selic meta (% a.a.)" },
  cdi: { code: 4389, label: "CDI anualizado base 252 (% a.a.)" },
  ipca12m: { code: 13522, label: "IPCA acumulado em 12 meses (%)" },
} as const;

export type MacroKey = keyof typeof SGS_SERIES;

export type MacroIndicator = {
  key: MacroKey;
  label: string;
  value: number;
  referenceDate: string; // dd/mm/aaaa, como publicado pelo BCB
};

type SgsPoint = { data: string; dataFim?: string; valor: string };

const fmtBrDate = (d: Date) =>
  `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

/**
 * Último ponto publicado de uma série do SGS.
 * O endpoint "ultimos/N" às vezes responde 304 sem conteúdo; nesse caso consulta por intervalo de datas.
 */
async function sgsLatest(code: number, revalidateSeconds: number): Promise<SgsPoint | undefined> {
  const base = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados`;
  try {
    const json = (await getJson(`${base}/ultimos/1?formato=json`, revalidateSeconds)) as SgsPoint[];
    if (json.length) return json.at(-1);
  } catch {
    // tenta pelo intervalo de datas abaixo
  }
  const end = new Date();
  const start = new Date(end.getTime() - 400 * 24 * 3600 * 1000);
  const json = (await getJson(
    `${base}?formato=json&dataInicial=${fmtBrDate(start)}&dataFinal=${fmtBrDate(new Date(end.getTime() + 40 * 24 * 3600 * 1000))}`,
    revalidateSeconds,
  )) as SgsPoint[];
  return json.at(-1);
}

/** A série da Selic meta publica valores até a próxima reunião do Copom; nunca exibe data futura. */
function notAfterToday(brDate: string) {
  const [d, m, y] = brDate.split("/").map(Number);
  const today = new Date();
  return new Date(Date.UTC(y, m - 1, d)) > today ? fmtBrDate(today) : brDate;
}

async function fetchSgs(key: MacroKey): Promise<Result<MacroIndicator>> {
  const { code, label } = SGS_SERIES[key];
  const source = `Banco Central do Brasil - SGS série ${code}`;
  try {
    const last = await sgsLatest(code, 15 * 60);
    const value = last ? Number(last.valor.replace(",", ".")) : NaN;
    if (!last || !Number.isFinite(value)) {
      return { ok: false, error: "Série sem valor publicado", source };
    }
    return {
      ok: true,
      // IPCA 12m é mensal: o BCB publica "01/mm/aaaa", que parece um dia. Mostramos "mm/aaaa".
      data: { key, label, value, referenceDate: key === "ipca12m" ? last.data.slice(3) : notAfterToday(last.data) },
      source,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar o BCB: ${errorMessage(err)}`, source };
  }
}

/**
 * Uma leitura por renderização: todos os blocos da página (Seu bolso, Juros compostos, Seu dinheiro agora…)
 * recebem o mesmo CDI com a mesma data. Antes, cada bloco consultava por conta própria e podia cair em
 * entradas de cache diferentes do BCB (ex.: CDI de 28/12 num bloco e de 29/12 noutro).
 */
export const getMacroIndicators = cache(async function getMacroIndicators() {
  const [selic, cdi, ipca12m] = await Promise.all([
    fetchSgs("selic"),
    fetchSgs("cdi"),
    fetchSgs("ipca12m"),
  ]);
  return { selic, cdi, ipca12m };
});

/* ------------------------------------------------------------------ */
/* brapi.dev - ações e FIIs                                            */
/* ------------------------------------------------------------------ */

export type Quote = {
  symbol: string;
  name: string | null;
  currency: string | null;
  price: number | null;
  changePercent: number | null;
  marketTime: string | null;
  marketCap: number | null;
  priceEarnings: number | null; // P/L
  earningsPerShare: number | null; // LPA
  fiftyTwoWeekLow: number | null;
  fiftyTwoWeekHigh: number | null;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : null);

const TICKER_RE = /^[A-Z0-9]{4,6}[0-9]{1,2}$|^\^?[A-Z0-9.]{2,10}$/;

export async function getQuotes(tickers: string[]): Promise<Result<{ quotes: Quote[]; missing: string[] }>> {
  const source = "B3 via Yahoo Finance e brapi.dev";
  const clean = [...new Set(tickers.map((t) => t.trim().toUpperCase()))].filter((t) => TICKER_RE.test(t));
  if (clean.length === 0) return { ok: false, error: "Nenhum ticker válido informado", source };

  const token = process.env.BRAPI_TOKEN;
  const quotes: Quote[] = [];
  const missing: string[] = [];

  // 1) Yahoo Finance em lote (dados da B3 com o atraso regulamentar de 15 min), com P/L e LPA do último balanço (Fundamentus)
  const live = await getLiveQuotes(clean).catch(() => ({} as Record<string, LiveQuote>));
  const [fund, list] = Object.keys(live).length
    ? await Promise.all([import("./fundamentals").then((m) => m.getStockTable()).catch(() => null), getListedAssets().catch(() => null)])
    : [null, null];
  for (const t of clean) {
    const q = live[t];
    if (!q) continue;
    const f = fund?.[t];
    const lpa = f?.price && f.pl ? f.price / f.pl : null;
    // Valor de mercado da lista da B3 (brapi), ajustado ao preço atual
    const l = list?.ok ? list.data.find((a) => a.symbol === t) : undefined;
    const mcap = l?.marketCap && l.price ? (l.marketCap * q.price) / l.price : null;
    quotes.push({
      symbol: t, name: q.name, currency: "BRL", price: q.price, changePercent: q.changePercent, marketTime: q.time, marketCap: mcap,
      priceEarnings: lpa ? q.price / lpa : null, earningsPerShare: lpa, fiftyTwoWeekLow: q.w52Low, fiftyTwoWeekHigh: q.w52High,
    });
  }
  if (quotes.length === clean.length) {
    quotes.sort((a, b) => clean.indexOf(a.symbol) - clean.indexOf(b.symbol));
    return { ok: true, data: { quotes, missing }, source: "B3 via Yahoo Finance (atraso de até 15 min) · P/L: Fundamentus", fetchedAt: new Date().toISOString() };
  }

  // 2) brapi, um ticker por chamada (o plano gratuito não aceita lote), só para o que faltou
  await Promise.all(
    clean.filter((t) => !live[t]).map(async (ticker) => {
      try {
        // Token no cabeçalho (e não na URL) para não aparecer em logs.
        const json = (await getJson(
          `https://brapi.dev/api/quote/${encodeURIComponent(ticker)}?fundamental=true`,
          2 * 60,
          token ? { Authorization: `Bearer ${token}` } : undefined,
        )) as { results?: Array<Record<string, unknown>> };
        const r = json.results?.[0];
        if (!r || num(r.regularMarketPrice) === null) {
          missing.push(ticker);
          return;
        }
        quotes.push({
          symbol: str(r.symbol) ?? ticker,
          name: str(r.longName) ?? str(r.shortName),
          currency: str(r.currency),
          price: num(r.regularMarketPrice),
          changePercent: num(r.regularMarketChangePercent),
          marketTime: str(r.regularMarketTime),
          marketCap: num(r.marketCap),
          priceEarnings: num(r.priceEarnings),
          earningsPerShare: num(r.earningsPerShare),
          fiftyTwoWeekLow: num(r.fiftyTwoWeekLow),
          fiftyTwoWeekHigh: num(r.fiftyTwoWeekHigh),
        });
      } catch {
        missing.push(ticker);
      }
    }),
  );

  // Plano gratuito da brapi: a cota mensal de /quote acaba e só os tickers de teste seguem respondendo.
  // A lista da B3 (/quote/list) continua disponível; dela tiramos preço, variação e valor de mercado.
  if (missing.length > 0) {
    const list = await getListedAssets().catch(() => null);
    if (list?.ok) {
      for (const t of [...missing]) {
        const a = list.data.find((x) => x.symbol === t);
        if (!a) continue;
        missing.splice(missing.indexOf(t), 1);
        quotes.push({
          symbol: a.symbol, name: a.name, currency: "BRL", price: a.price, changePercent: a.changePercent, marketTime: list.fetchedAt,
          marketCap: a.marketCap, priceEarnings: null, earningsPerShare: null, fiftyTwoWeekLow: null, fiftyTwoWeekHigh: null,
        });
      }
    }
  }

  if (quotes.length === 0) {
    return {
      ok: false,
      error: token
        ? `Cotação indisponível para: ${missing.join(", ")}`
        : `Cotação indisponível para: ${missing.join(", ")} (BRAPI_TOKEN não configurado)`,
      source,
    };
  }
  quotes.sort((a, b) => clean.indexOf(a.symbol) - clean.indexOf(b.symbol));
  return { ok: true, data: { quotes, missing }, source, fetchedAt: new Date().toISOString() };
}

/* ------------------------------------------------------------------ */
/* CoinGecko - criptoativos                                            */
/* ------------------------------------------------------------------ */

export type CryptoQuote = {
  id: string;
  priceBrl: number;
  change24h: number | null;
  marketCapBrl: number | null;
  lastUpdated: string | null;
};

const CRYPTO_ID_RE = /^[a-z0-9-]{2,64}$/;

export async function getCryptoQuotes(ids: string[]): Promise<Result<{ quotes: CryptoQuote[]; missing: string[] }>> {
  const source = "CoinGecko";
  const clean = [...new Set(ids.map((i) => i.trim().toLowerCase()))].filter((i) => CRYPTO_ID_RE.test(i));
  if (clean.length === 0) return { ok: false, error: "Nenhum identificador válido informado", source };

  const params = new URLSearchParams({
    ids: clean.join(","),
    vs_currencies: "brl",
    include_24hr_change: "true",
    include_market_cap: "true",
    include_last_updated_at: "true",
  });
  try {
    const json = (await getJson(
      `https://api.coingecko.com/api/v3/simple/price?${params}`,
      60,
    )) as Record<string, Record<string, number>>;
    const quotes: CryptoQuote[] = [];
    const missing: string[] = [];
    for (const id of clean) {
      const row = json[id];
      const price = num(row?.brl);
      if (!row || price === null) {
        missing.push(id);
        continue;
      }
      quotes.push({
        id,
        priceBrl: price,
        change24h: num(row.brl_24h_change),
        marketCapBrl: num(row.brl_market_cap),
        lastUpdated: num(row.last_updated_at) ? new Date(row.last_updated_at * 1000).toISOString() : null,
      });
    }
    if (quotes.length === 0) {
      return { ok: false, error: `Cotação indisponível para: ${missing.join(", ")}`, source };
    }
    return { ok: true, data: { quotes, missing }, source, fetchedAt: stamp(json) };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar a CoinGecko: ${errorMessage(err)}`, source };
  }
}

/* ------------------------------------------------------------------ */
/* Poupança (BCB SGS 195)                                              */
/* ------------------------------------------------------------------ */

export type Poupanca = { monthly: number; annualized: number; periodStart: string; periodEnd: string };

/** Rentabilidade da poupança (depósitos a partir de 04/05/2012) no último período mensal publicado. */
export async function getPoupanca(): Promise<Result<Poupanca>> {
  const source = "Banco Central do Brasil - SGS série 195";
  try {
    const last = await sgsLatest(195, 6 * 60 * 60);
    const monthly = last ? Number(last.valor.replace(",", ".")) : NaN;
    if (!last || !Number.isFinite(monthly)) return { ok: false, error: "Série sem valor publicado", source };
    return {
      ok: true,
      data: {
        monthly,
        annualized: (Math.pow(1 + monthly / 100, 12) - 1) * 100,
        periodStart: last.data,
        periodEnd: last.dataFim ?? "",
      },
      source,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar o BCB: ${errorMessage(err)}`, source };
  }
}

/* ------------------------------------------------------------------ */
/* brapi.dev - lista de ativos da B3                                   */
/* ------------------------------------------------------------------ */

export type AssetClass = "Ações" | "FIIs" | "ETFs" | "BDRs" | "Fiagro" | "FI-Infra" | "Cripto";

export type ListedAsset = {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  sector: string | null;
  price: number | null;
  changePercent: number | null;
  volume: number | null;
  marketCap: number | null;
  /** Horário do último negócio, quando a cotação veio da fonte ao vivo (ISO) */
  time?: string | null;
  /** Fonte do preço e da variação exibidos */
  quoteSource?: string;
};

/**
 * Camada única de cotações: sobrepõe às linhas da lista da B3 (brapi, lida a cada 3 h) o preço e a variação
 * da MESMA fonte ao vivo usada na barra superior (Yahoo Finance, atraso de 15 min), com o horário do último negócio.
 * Assim o mesmo ativo mostra os mesmos números na barra, no mapa e nas listas. Sem cotação ao vivo, fica o dado da
 * lista, identificado como tal (nunca vira R$ 0,00).
 */
export async function withLiveQuotes(assets: ListedAsset[], revalidateSeconds = 15): Promise<ListedAsset[]> {
  const b3 = assets.filter((a) => a.assetClass !== "Cripto").map((a) => a.symbol);
  if (!b3.length) return assets;
  const live = await getLiveQuotes(b3, revalidateSeconds).catch(() => ({} as Record<string, LiveQuote>));
  return assets.map((a) => {
    const q = live[a.symbol];
    if (!q || !(q.price > 0)) return { ...a, quoteSource: a.quoteSource ?? "lista da B3 (brapi)" };
    const mcap = a.marketCap && a.price ? (a.marketCap * q.price) / a.price : a.marketCap;
    return { ...a, price: q.price, changePercent: q.changePercent, marketCap: mcap, time: q.time, quoteSource: "B3 via Yahoo Finance (atraso de 15 min)" };
  });
}

const SECTOR_PT: Record<string, string> = {
  "Retail Trade": "Varejo",
  "Energy Minerals": "Petróleo e gás",
  "Health Services": "Saúde",
  "Health Technology": "Saúde (tecnologia)",
  Utilities: "Energia e saneamento",
  Finance: "Financeiro",
  "Consumer Services": "Serviços ao consumidor",
  "Consumer Non-Durables": "Consumo não-cíclico",
  "Consumer Durables": "Consumo durável",
  "Non-Energy Minerals": "Mineração e siderurgia",
  "Commercial Services": "Serviços comerciais",
  "Distribution Services": "Distribuição",
  Transportation: "Transporte e logística",
  "Technology Services": "Tecnologia",
  "Electronic Technology": "Eletrônicos",
  "Process Industries": "Química e papel",
  Communications: "Telecomunicações",
  "Producer Manufacturing": "Bens de capital",
  "Industrial Services": "Serviços industriais",
  Miscellaneous: "Outros",
};

function classOf(type: unknown, subType: unknown): AssetClass | null {
  if (type === "stock") return "Ações";
  if (type === "bdr") return "BDRs";
  if (type === "fund") {
    if (subType === "fii") return "FIIs";
    if (subType === "etf") return "ETFs";
    if (subType === "fi-agro") return "Fiagro";
    if (subType === "fi-infra") return "FI-Infra";
  }
  return null;
}

/**
 * Lista todos os ativos listados na B3 por tipo (ações, FIIs, Fiagro, FI-Infra, ETFs e BDRs), inclusive os de pouca negociação.
 * Três requisições a cada 3 h, cada uma com a lista completa do tipo.
 */
export async function getListedAssets(): Promise<Result<ListedAsset[]>> {
  const source = "brapi.dev";
  const token = process.env.BRAPI_TOKEN;
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
  const seen = new Set<string>();
  const queries = [
    // limit=1000 traz a lista inteira de cada tipo numa só requisição (hoje ~750 ações, ~700 fundos, ~870 BDRs)
    { type: "stock", limit: 1000 },
    { type: "fund", limit: 1000 },
    { type: "bdr", limit: 1000 },
  ];
  const settled = await Promise.allSettled(
    queries.map((q) =>
      getJson(
        `https://brapi.dev/api/quote/list?type=${q.type}&sortBy=volume&sortOrder=desc&limit=${q.limit}`,
        // Plano gratuito da brapi: 1.000 requisições a cada 30 dias. 3 listas a cada 3 h ≈ 720/mês, sobra para buscas avulsas.
        3 * 3600,
        headers,
      ),
    ),
  );

  const assets: ListedAsset[] = [];
  for (const r of settled) {
    if (r.status !== "fulfilled") continue;
    const rows = (r.value as { stocks?: Array<Record<string, unknown>> }).stocks ?? [];
    for (const s of rows) {
      const assetClass = classOf(s.type, s.subType);
      const symbol = str(s.stock);
      if (!assetClass || !symbol || num(s.close) === null) continue;
      // Ignora tickers do mercado fracionário (BPAC3F etc.): mesmo ativo do lote padrão
      if (/\dF$/.test(symbol)) continue;
      // Ignora direitos e recibos de subscrição (ações: finais 1, 2, 9, 10; fundos: finais 12 a 15)
      if (assetClass === "Ações" ? /[A-Z](1|2|9|10)$/.test(symbol) : /1[2-5]$/.test(symbol)) continue;
      const sector = str(s.sector);
      if (seen.has(symbol)) continue;
      seen.add(symbol);
      assets.push({
        symbol,
        name: str(s.name) ?? symbol,
        assetClass,
        sector: assetClass === "Ações" && sector ? SECTOR_PT[sector] ?? sector : null,
        price: num(s.close),
        changePercent: num(s.change),
        volume: num(s.volume),
        marketCap: num(s.market_cap),
      });
    }
  }

  if (assets.length === 0) {
    const reason = settled.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason;
    return { ok: false, error: `Lista de ativos indisponível${reason ? `: ${errorMessage(reason)}` : ""}`, source };
  }
  return { ok: true, data: assets, source, fetchedAt: stamp(...settled.map((r) => (r.status === "fulfilled" ? r.value : null))) };
}

/**
 * Busca um código específico na B3 (brapi), para os que não estão entre os mais negociados.
 * Traz o tipo oficial do ativo: ação, FII, Fiagro, FI-Infra, ETF ou BDR.
 */
export async function lookupAsset(symbol: string): Promise<ListedAsset | null> {
  const token = process.env.BRAPI_TOKEN;
  try {
    const json = (await getJson(
      `https://brapi.dev/api/quote/list?search=${encodeURIComponent(symbol)}&limit=5`,
      6 * 3600,
      token ? { Authorization: `Bearer ${token}` } : undefined,
    )) as { stocks?: Array<Record<string, unknown>> };
    const s = (json.stocks ?? []).find((x) => str(x.stock) === symbol);
    const assetClass = s ? classOf(s.type, s.subType) : null;
    if (!s || !assetClass) return null;
    return {
      symbol, name: str(s.name) ?? symbol, assetClass, sector: null,
      price: num(s.close), changePercent: num(s.change), volume: num(s.volume), marketCap: num(s.market_cap),
    };
  } catch {
    return null;
  }
}

/** Os 30 maiores criptoativos por valor de mercado, em reais (CoinGecko). */
export async function getCryptoMarkets(): Promise<Result<ListedAsset[]>> {
  const source = "CoinGecko";
  try {
    const json = (await getJson(
      "https://api.coingecko.com/api/v3/coins/markets?vs_currency=brl&order=market_cap_desc&per_page=30&page=1",
      60,
    )) as Array<Record<string, unknown>>;
    const STABLE = new Set(["usdt", "usdc", "dai", "fdusd", "usde", "tusd", "pyusd", "usds", "usd1"]);
    const data = json.flatMap((c): ListedAsset[] => {
      const symbol = str(c.symbol)?.toUpperCase();
      if (!symbol || num(c.current_price) === null) return [];
      return [
        {
          symbol,
          name: str(c.name) ?? symbol,
          assetClass: "Cripto",
          sector: STABLE.has(symbol.toLowerCase()) ? "Stablecoin" : null,
          price: num(c.current_price),
          changePercent: num(c.price_change_percentage_24h),
          volume: num(c.total_volume),
          marketCap: num(c.market_cap),
        },
      ];
    });
    if (data.length === 0) return { ok: false, error: "Lista de criptoativos vazia", source };
    return { ok: true, data, source, fetchedAt: stamp(json) };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar a CoinGecko: ${errorMessage(err)}`, source };
  }
}

/* ------------------------------------------------------------------ */
/* Painel: dólar PTAX e criptos com histórico de 7 dias                */
/* ------------------------------------------------------------------ */

export type SeriesPoint = { date: string; value: number };

/** Dólar comercial (venda), SGS série 1 - últimos 20 pregões publicados (o BCB aceita no máximo 20 por consulta). */
export async function getDollarSeries(): Promise<Result<SeriesPoint[]>> {
  const source = "Banco Central do Brasil - SGS série 1 (dólar comercial, venda)";
  try {
    const base = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados";
    let json: SgsPoint[] = [];
    try {
      json = (await getJson(`${base}/ultimos/20?formato=json`, 30 * 60)) as SgsPoint[];
    } catch {
      const end = new Date();
      const start = new Date(end.getTime() - 60 * 24 * 3600 * 1000);
      json = (await getJson(`${base}?formato=json&dataInicial=${fmtBrDate(start)}&dataFinal=${fmtBrDate(end)}`, 30 * 60)) as SgsPoint[];
    }
    const data = json
      .map((p) => ({ date: p.data, value: Number(p.valor.replace(",", ".")) }))
      .filter((p) => Number.isFinite(p.value))
      .slice(-20);
    if (data.length < 2) return { ok: false, error: "Série sem valores suficientes", source };
    // Último ponto = dólar à vista de agora (o PTAX de hoje só fecha às 13h e a série do SGS sai no dia seguinte)
    const spot = await getSpotDollar();
    if (spot.ok) {
      const today = new Date(spot.data.time).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
      const hist = data.filter((p) => p.date !== today).slice(-19);
      return { ok: true, data: [...hist, { date: today, value: spot.data.price }], source: `${source}; hoje: ${spot.data.source}`, fetchedAt: spot.data.time };
    }
    return { ok: true, data, source, fetchedAt: stamp(json) };
  } catch (err) {
    // Reserva: dólar comercial (USD/BRL) no Yahoo Finance, quando o BCB está fora do ar
    try {
      const { data, fetchedAt } = await yahooDaily("BRL=X", "1mo", 10);
      const pts = data.slice(-20).map((k) => ({ date: new Date(k.t).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }), value: k.c }));
      return { ok: true, data: pts, source: "Dólar comercial USD/BRL via Yahoo Finance (BCB fora do ar agora)", fetchedAt };
    } catch {
      return { ok: false, error: `Falha ao consultar o BCB: ${errorMessage(err)}`, source };
    }
  }
}

export type CryptoSpark = { id: string; symbol: string; name: string; price: number; change24h: number | null; spark: number[] };

/** Preço, variação de 24h e histórico de 7 dias (CoinGecko). */
export async function getCryptoSparks(ids: string[], revalidateSeconds = 60): Promise<Result<CryptoSpark[]>> {
  const source = "CoinGecko";
  const clean = ids.filter((i) => CRYPTO_ID_RE.test(i));
  try {
    const json = (await getJson(
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=brl&ids=${clean.join(",")}&sparkline=true&price_change_percentage=24h`,
      revalidateSeconds,
    )) as Array<Record<string, unknown>>;
    const data = json.flatMap((c): CryptoSpark[] => {
      const price = num(c.current_price);
      const spark = ((c.sparkline_in_7d as { price?: unknown[] } | undefined)?.price ?? []).filter(
        (v): v is number => typeof v === "number" && Number.isFinite(v),
      );
      if (price === null) return [];
      return [{ id: String(c.id), symbol: (str(c.symbol) ?? "").toUpperCase(), name: str(c.name) ?? String(c.id), price, change24h: num(c.price_change_percentage_24h), spark }];
    });
    if (!data.length) return { ok: false, error: "Sem dados de cripto", source };
    return { ok: true, data, source, fetchedAt: stamp(json) };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar a CoinGecko: ${errorMessage(err)}`, source };
  }
}

/* ------------------------------------------------------------------ */
/* IPCA mensal (SGS 433) desde 1995, para a máquina do tempo da inflação */
/* ------------------------------------------------------------------ */

export type MonthlyPoint = { month: string; value: number }; // aaaa-mm, % no mês

export async function getIpcaMonthly(): Promise<Result<MonthlyPoint[]>> {
  const source = "Banco Central do Brasil - SGS série 433 (IPCA mensal)";
  try {
    const end = new Date();
    const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados?formato=json&dataInicial=01/01/1995&dataFinal=${String(end.getUTCDate()).padStart(2, "0")}/${String(end.getUTCMonth() + 1).padStart(2, "0")}/${end.getUTCFullYear()}`;
    const json = (await getJson(url, 60 * 60 * 12)) as Array<{ data: string; valor: string }>;
    const data = json
      .map((p) => { const [, m, y] = p.data.split("/"); return { month: `${y}-${m}`, value: Number(p.valor.replace(",", ".")) }; })
      .filter((p) => Number.isFinite(p.value));
    if (data.length < 24) return { ok: false, error: "Série incompleta", source };
    return { ok: true, data, source, fetchedAt: stamp(json) };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar o BCB: ${errorMessage(err)}`, source };
  }
}

/* ------------------------------------------------------------------ */
/* Ibovespa diário (B3, via Yahoo Finance ^BVSP)                       */
/* ------------------------------------------------------------------ */

export type Candle = { t: number; o: number; h: number; l: number; c: number };

/** Velas diárias do Ibovespa (1 ano). Dados da B3 distribuídos pelo Yahoo Finance; com reserva da última resposta real. */
/** Candles diários do Yahoo Finance (query1 e query2 como reserva). */
async function yahooDaily(symbol: string, range: string, minPoints: number): Promise<{ data: Candle[]; fetchedAt: string }> {
  let lastErr: unknown;
  for (const host of ["query1", "query2"]) {
    try {
      const json = (await getJson(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`, 15 * 60)) as {
        chart?: { result?: Array<{ timestamp?: number[]; indicators?: { quote?: Array<Record<string, Array<number | null>>> } }> };
      };
      const r = json.chart?.result?.[0];
      const q = r?.indicators?.quote?.[0] ?? {};
      const data = (r?.timestamp ?? []).map((t, i) => ({ t: t * 1000, o: Number(q.open?.[i]), h: Number(q.high?.[i]), l: Number(q.low?.[i]), c: Number(q.close?.[i]) }))
        .filter((k) => [k.o, k.h, k.l, k.c].every((v) => Number.isFinite(v) && v > 0));
      if (data.length >= minPoints) return { data, fetchedAt: stamp(json) };
      lastErr = new Error("Série incompleta");
    } catch (err) { lastErr = err; }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Yahoo Finance indisponível");
}

export async function getIbovDaily(): Promise<Result<Candle[]>> {
  const source = "B3 · Ibovespa (^BVSP) via Yahoo Finance";
  try {
    const [{ data, fetchedAt }, live] = await Promise.all([yahooDaily("^BVSP", "1y", 100), getLiveQuotes(["^BVSP"]).catch(() => ({} as Record<string, LiveQuote>))]);
    const q = live["^BVSP"];
    if (q) {
      // Vela de hoje com o último negócio (a série diária fica em cache por mais tempo)
      const day = (t: number) => new Date(t).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
      const t = +new Date(q.time), last = data.at(-1)!;
      if (day(last.t) === day(t)) data[data.length - 1] = { ...last, c: q.price, h: Math.max(last.h, q.price), l: Math.min(last.l, q.price) };
      else if (t > last.t) data.push({ t, o: q.prevClose ?? last.c, h: Math.max(q.dayHigh ?? q.price, q.price), l: Math.min(q.dayLow ?? q.price, q.price), c: q.price });
      return { ok: true, data, source: "B3 · Ibovespa (^BVSP) via Yahoo Finance, atraso de até 15 min", fetchedAt: q.time };
    }
    return { ok: true, data, source, fetchedAt };
  } catch (err) {
    return { ok: false, error: `Ibovespa indisponível: ${errorMessage(err)}`, source };
  }
}

/** Fechamentos diários de um ativo da B3 (1 ano) para retornos e minigráfico. */
export async function getDailyCloses(ticker: string): Promise<{ closes: Array<{ t: number; c: number }>; fetchedAt: string } | null> {
  try {
    const { data, fetchedAt } = await yahooDaily(yahooSymbol(ticker), "1y", 15);
    // Remove preços isolados errados (pico que se desfaz no pregão seguinte, comum em séries gratuitas)
    const closes = data.map((k) => ({ t: k.t, c: k.c })).filter((k, i, a) => {
      if (i === 0 || i === a.length - 1) return true;
      const up = k.c / a[i - 1].c - 1, back = a[i + 1].c / k.c - 1;
      return !(Math.abs(up) > 0.12 && Math.abs(back) > 0.1 && Math.sign(up) !== Math.sign(back));
    });
    return { closes, fetchedAt };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Histórico mensal de Selic meta e IPCA 12 meses (BCB, SGS 432 e 13522) */
/* ------------------------------------------------------------------ */

/** Último valor de cada mês nos últimos `years` anos, sem datas futuras (a Selic meta é publicada até o próximo Copom). */
export async function getMacroHistory(years = 5): Promise<Result<{ selic: MonthlyPoint[]; ipca12: MonthlyPoint[] }>> {
  const source = "Banco Central do Brasil - SGS séries 432 (Selic meta) e 13522 (IPCA 12 meses)";
  try {
    const end = new Date(), start = new Date(end.getTime() - years * 365.25 * 864e5);
    const url = (code: number) => `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados?formato=json&dataInicial=${fmtBrDate(start)}&dataFinal=${fmtBrDate(end)}`;
    const [s, i] = (await Promise.all([getJson(url(432), 60 * 60 * 6), getJson(url(13522), 60 * 60 * 6)])) as [SgsPoint[], SgsPoint[]];
    const monthly = (pts: SgsPoint[]) => {
      const m = new Map<string, number>();
      for (const p of pts) {
        const [d, mo, y] = p.data.split("/").map(Number);
        if (Date.UTC(y, mo - 1, d) > end.getTime()) continue;
        const v = Number(p.valor.replace(",", "."));
        if (Number.isFinite(v)) m.set(`${y}-${String(mo).padStart(2, "0")}`, v);
      }
      return [...m].map(([month, value]) => ({ month, value })).sort((a, b) => a.month.localeCompare(b.month));
    };
    const selic = monthly(s), ipca12 = monthly(i);
    if (selic.length < 12 || ipca12.length < 12) return { ok: false, error: "Série incompleta", source };
    return { ok: true, data: { selic, ipca12 }, source, fetchedAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar o BCB: ${errorMessage(err)}`, source };
  }
}

/* ------------------------------------------------------------------ */
/* Proventos (B3 via Yahoo Finance): data ex e valor por ação/cota     */
/* ------------------------------------------------------------------ */

export type DividendEvent = { exDate: string; amount: number };

/** Proventos dos últimos 2 anos e o último preço. A data do Yahoo é a data ex (1º pregão sem direito). */
export async function getDividends(ticker: string): Promise<{ events: DividendEvent[]; price: number | null; fetchedAt: string } | null> {
  for (const host of ["query1", "query2"]) {
    try {
      const json = (await getJson(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol(ticker))}?range=2y&interval=1mo&events=div`, 6 * 3600)) as {
        chart?: { result?: Array<{ meta?: { regularMarketPrice?: number }; events?: { dividends?: Record<string, { amount?: number; date?: number }> } }> };
      };
      const r = json.chart?.result?.[0];
      if (!r) continue;
      const events = Object.values(r.events?.dividends ?? {})
        .filter((d) => Number.isFinite(d.amount) && d.amount! > 0 && Number.isFinite(d.date))
        .map((d) => ({ exDate: new Date(d.date! * 1000).toISOString().slice(0, 10), amount: d.amount! }))
        .sort((a, b) => b.exDate.localeCompare(a.exDate));
      return { events, price: Number.isFinite(r.meta?.regularMarketPrice) ? r.meta!.regularMarketPrice! : null, fetchedAt: stamp(json) };
    } catch { /* tenta o outro host */ }
  }
  return null;
}
