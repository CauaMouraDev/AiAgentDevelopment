/**
 * Camada de dados de mercado.
 *
 * Fontes públicas:
 *  - Banco Central do Brasil (SGS): Selic, CDI, IPCA
 *  - brapi.dev: cotações e alguns indicadores de ações e FIIs da B3
 *  - CoinGecko: cotações de criptoativos em BRL
 *
 * Regra de ouro (mesma do FinAgent AI): nunca inventar números.
 * Toda função devolve `ok: false` com o motivo quando o dado não está disponível.
 */

export type Result<T> =
  | { ok: true; data: T; source: string; fetchedAt: string }
  | { ok: false; error: string; source: string };

const TIMEOUT_MS = 8000;

async function getJson(url: string, revalidateSeconds: number, headers?: Record<string, string>) {
  const res = await fetch(url, {
    headers: { Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    next: { revalidate: revalidateSeconds },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err);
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

async function fetchSgs(key: MacroKey): Promise<Result<MacroIndicator>> {
  const { code, label } = SGS_SERIES[key];
  const source = `Banco Central do Brasil - SGS série ${code}`;
  try {
    const json = (await getJson(
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados/ultimos/1?formato=json`,
      60 * 60,
    )) as Array<{ data: string; valor: string }>;
    const last = json.at(-1);
    const value = last ? Number(last.valor.replace(",", ".")) : NaN;
    if (!last || !Number.isFinite(value)) {
      return { ok: false, error: "Série sem valor publicado", source };
    }
    return {
      ok: true,
      data: { key, label, value, referenceDate: last.data },
      source,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar o BCB: ${errorMessage(err)}`, source };
  }
}

export async function getMacroIndicators() {
  const [selic, cdi, ipca12m] = await Promise.all([
    fetchSgs("selic"),
    fetchSgs("cdi"),
    fetchSgs("ipca12m"),
  ]);
  return { selic, cdi, ipca12m };
}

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
  const source = "brapi.dev";
  const clean = [...new Set(tickers.map((t) => t.trim().toUpperCase()))].filter((t) => TICKER_RE.test(t));
  if (clean.length === 0) return { ok: false, error: "Nenhum ticker válido informado", source };

  const token = process.env.BRAPI_TOKEN;
  const quotes: Quote[] = [];
  const missing: string[] = [];

  // Uma requisição por ticker: o plano gratuito da brapi não aceita múltiplos tickers por chamada.
  await Promise.all(
    clean.map(async (ticker) => {
      try {
        // Token no cabeçalho (e não na URL) para não aparecer em logs.
        const json = (await getJson(
          `https://brapi.dev/api/quote/${encodeURIComponent(ticker)}?fundamental=true`,
          5 * 60,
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
      5 * 60,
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
    return { ok: true, data: { quotes, missing }, source, fetchedAt: new Date().toISOString() };
  } catch (err) {
    return { ok: false, error: `Falha ao consultar a CoinGecko: ${errorMessage(err)}`, source };
  }
}
