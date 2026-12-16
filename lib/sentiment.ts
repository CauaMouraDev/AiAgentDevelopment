/**
 * Índices de medo e ganância, todos com dados reais:
 *  - Bolsa americana: CNN Business Fear & Greed Index (7 componentes, calculado pela CNN)
 *  - Cripto: Crypto Fear & Greed Index da Alternative.me
 *  - Bolsa brasileira: Termômetro B3 Monixing, calculado aqui a partir de dados públicos
 *    (Ibovespa diário, amplitude das ações mais negociadas, dólar PTAX e CDI), com metodologia aberta.
 * Nada é estimado: componente sem dado fica de fora e o índice mostra quantos entraram no cálculo.
 */
import { fmtDateTime } from "./format";
import { getIbovDaily, getListedAssets, getMacroIndicators, getDollarSeries } from "./market";
import { loadSnapshot, loadSnapshotsByPrefix, saveSnapshot, restoredAt } from "./snapshots";

export type Zone = "medo extremo" | "medo" | "neutro" | "ganância" | "ganância extrema";
export type Component = { id: string; label: string; score: number; value: string; hint: string };
export type Gauge = {
  id: "b3" | "eua" | "cripto";
  title: string;
  subtitle: string;
  score: number;
  zone: Zone;
  previous: Array<{ label: string; score: number }>;
  history: Array<{ t: number; v: number }>; // últimos ~90 dias, quando a fonte publica
  components: Component[];
  of?: number; // componentes previstos (B3)
  source: string;
  sourceUrl: string;
  asOf: string; // ISO
};
export type SentimentResult = { ok: true; data: Gauge } | { ok: false; error: string; source: string };

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
export const zoneOf = (s: number): Zone => (s < 25 ? "medo extremo" : s < 45 ? "medo" : s <= 55 ? "neutro" : s <= 75 ? "ganância" : "ganância extrema");
const pct = (v: number, d = 1) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(d).replace(".", ",")}%`;

/** Busca com até 3 tentativas e reserva da última resposta real (mesma regra de lib/market). */
async function getJson(url: string, revalidate: number, headers: Record<string, string> = {}) {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": UA, ...headers }, signal: AbortSignal.timeout(9000), next: { revalidate } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      await saveSnapshot(url, json);
      return json;
    } catch (err) {
      last = err;
      if (i < 2) await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  const snap = await loadSnapshot(url);
  if (snap) return snap;
  throw last;
}
const asOf = (json: unknown, fallback?: string) => restoredAt(json) ?? fallback ?? new Date().toISOString();

/* ---------------- CNN (EUA) ---------------- */

const CNN_PARTS: Record<string, { label: string; hint: string }> = {
  market_momentum_sp500: { label: "Momento do S&P 500", hint: "S&P 500 contra a média de 125 dias" },
  stock_price_strength: { label: "Força dos preços", hint: "Ações na máxima × na mínima de 52 semanas (NYSE)" },
  stock_price_breadth: { label: "Amplitude", hint: "Volume das ações em alta × em queda (McClellan)" },
  put_call_options: { label: "Opções put/call", hint: "Proteção comprada × apostas de alta (média de 5 dias)" },
  market_volatility_vix: { label: "Volatilidade (VIX)", hint: "VIX contra a média de 50 dias" },
  safe_haven_demand: { label: "Busca por segurança", hint: "Ações × títulos do Tesouro americano (20 dias)" },
  junk_bond_demand: { label: "Títulos de alto risco", hint: "Spread entre junk bonds e títulos de grau de investimento" },
};

export async function getCnnFearGreed(): Promise<SentimentResult> {
  const source = "CNN Business Fear & Greed Index";
  try {
    const json = await getJson("https://production.dataviz.cnn.io/index/fearandgreed/graphdata", 30 * 60, {
      Referer: "https://edition.cnn.com/", Origin: "https://edition.cnn.com",
    });
    const fg = json?.fear_and_greed;
    const score = Number(fg?.score);
    if (!Number.isFinite(score)) return { ok: false, error: "Resposta sem pontuação", source };
    const components = Object.entries(CNN_PARTS).flatMap(([k, m]) => {
      const s = Number(json?.[k]?.score);
      return Number.isFinite(s) ? [{ id: k, label: m.label, score: clamp(s), value: zoneOf(s), hint: m.hint }] : [];
    });
    const hist = Array.isArray(json?.fear_and_greed_historical?.data) ? json.fear_and_greed_historical.data : [];
    const history = hist.map((p: { x: number; y: number }) => ({ t: Number(p.x), v: Number(p.y) }))
      .filter((p: { t: number; v: number }) => Number.isFinite(p.t) && Number.isFinite(p.v)).slice(-90);
    const prev = [["Fechamento anterior", fg.previous_close], ["1 semana", fg.previous_1_week], ["1 mês", fg.previous_1_month], ["1 ano", fg.previous_1_year]] as const;
    return {
      ok: true,
      data: {
        id: "eua", title: "Bolsa americana", subtitle: "CNN Fear & Greed", score: clamp(score), zone: zoneOf(score),
        previous: prev.filter(([, v]) => Number.isFinite(Number(v))).map(([label, v]) => ({ label, score: clamp(Number(v)) })),
        history, components, source, sourceUrl: "https://edition.cnn.com/markets/fear-and-greed",
        asOf: asOf(json, fg.timestamp ? new Date(fg.timestamp).toISOString() : undefined),
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err), source };
  }
}

/* ---------------- Alternative.me (cripto) ---------------- */

export async function getCryptoFearGreed(): Promise<SentimentResult> {
  const source = "Alternative.me Crypto Fear & Greed Index";
  try {
    const json = await getJson("https://api.alternative.me/fng/?limit=90&format=json", 30 * 60);
    const rows = (Array.isArray(json?.data) ? json.data : []) as Array<{ value: string; timestamp: string }>;
    const pts = rows.map((r) => ({ t: Number(r.timestamp) * 1000, v: Number(r.value) })).filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v));
    if (!pts.length) return { ok: false, error: "Resposta sem dados", source };
    const at = (i: number) => pts[i]?.v;
    const previous = ([["Ontem", 1], ["1 semana", 7], ["1 mês", 30]] as const).filter(([, i]) => Number.isFinite(at(i))).map(([label, i]) => ({ label, score: at(i)! }));
    return {
      ok: true,
      data: {
        id: "cripto", title: "Criptoativos", subtitle: "Crypto Fear & Greed", score: pts[0].v, zone: zoneOf(pts[0].v), previous,
        history: [...pts].reverse(),
        components: [
          { id: "vol", label: "Volatilidade", score: NaN, value: "25%", hint: "Oscilação do bitcoin contra as médias de 30 e 90 dias" },
          { id: "mom", label: "Momento e volume", score: NaN, value: "25%", hint: "Volume negociado contra as médias de 30 e 90 dias" },
          { id: "soc", label: "Redes sociais", score: NaN, value: "15%", hint: "Ritmo de menções e interações" },
          { id: "dom", label: "Dominância do bitcoin", score: NaN, value: "10%", hint: "Participação do BTC no mercado cripto" },
          { id: "trd", label: "Buscas", score: NaN, value: "10%", hint: "Tendência de buscas no Google" },
        ],
        source, sourceUrl: "https://alternative.me/crypto/fear-and-greed-index/", asOf: asOf(json, new Date(pts[0].t).toISOString()),
      },
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err), source };
  }
}

/* ---------------- Termômetro B3 (Monixing) ---------------- */

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const stdev = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };

export async function getB3FearGreed(): Promise<SentimentResult> {
  const source = "Termômetro B3 Monixing";
  const [ibov, list, dollar, macro] = await Promise.all([
    getIbovDaily().catch(() => null), getListedAssets().catch(() => null), getDollarSeries().catch(() => null), getMacroIndicators().catch(() => null),
  ]);
  const comps: Component[] = [];
  const stamps: number[] = [];
  const cdi = macro?.cdi.ok ? macro.cdi.data.value / 100 : null;

  if (ibov?.ok) {
    const c = ibov.data.map((p) => p.c), last = c.at(-1)!;
    stamps.push(ibov.data.at(-1)!.t);
    const ma125 = mean(c.slice(-125));
    const d = last / ma125 - 1;
    comps.push({ id: "momento", label: "Momento do Ibovespa", score: clamp(50 + (d / 0.08) * 50), value: pct(d), hint: "Distância do Ibovespa para a média de 125 pregões" });
    const win = c.slice(-252), lo = Math.min(...win), hi = Math.max(...win);
    if (hi > lo) comps.push({ id: "forca", label: "Força do preço", score: clamp(((last - lo) / (hi - lo)) * 100), value: `${Math.round(((last - lo) / (hi - lo)) * 100)}% da faixa`, hint: "Onde o Ibovespa está entre a mínima e a máxima de 52 semanas" });
    const rets = c.slice(1).map((v, i) => Math.log(v / c[i]));
    if (rets.length > 60) {
      const v20 = stdev(rets.slice(-20)) * Math.sqrt(252), vY = stdev(rets) * Math.sqrt(252), ratio = v20 / vY;
      comps.push({ id: "vol", label: "Volatilidade", score: clamp(50 - ((ratio - 1) / 0.5) * 50), value: `${(v20 * 100).toFixed(1).replace(".", ",")}% a.a.`, hint: `Oscilação dos últimos 20 pregões contra a média do ano (${(vY * 100).toFixed(1).replace(".", ",")}% a.a.)` });
    }
    if (c.length > 21 && cdi !== null) {
      const r20 = last / c.at(-21)! - 1, cdi20 = Math.pow(1 + cdi, 20 / 252) - 1, diff = r20 - cdi20;
      comps.push({ id: "seguranca", label: "Bolsa × renda fixa", score: clamp(50 + (diff / 0.06) * 50), value: pct(diff), hint: "Retorno do Ibovespa em 20 pregões menos o CDI do período" });
    }
  }
  if (list?.ok) {
    const stocks = list.data.filter((a) => a.assetClass === "Ações" && a.changePercent !== null && (a.volume ?? 0) > 500_000);
    const up = stocks.filter((a) => (a.changePercent ?? 0) > 0).length, down = stocks.filter((a) => (a.changePercent ?? 0) < 0).length;
    if (up + down >= 30) comps.push({ id: "amplitude", label: "Amplitude", score: (up / (up + down)) * 100, value: `${up} sobem · ${down} caem`, hint: `Ações mais negociadas da B3, variação do dia na leitura de ${fmtDateTime(list.fetchedAt)} (${up + down} papéis)` });
  }
  if (dollar?.ok && dollar.data.length >= 15) {
    const pts = dollar.data, chg = pts.at(-1)!.value / pts[0].value - 1;
    comps.push({ id: "dolar", label: "Dólar", score: clamp(50 - (chg / 0.05) * 50), value: `R$ ${pts.at(-1)!.value.toFixed(4).replace(".", ",")} (${pct(chg)})`, hint: `Variação do dólar (PTAX nos dias anteriores, cotação à vista hoje) em ${pts.length} pregões: real fraco indica aversão a risco` });
  }
  if (comps.length < 3) return { ok: false, error: "Poucos componentes com dados agora", source };
  const score = mean(comps.map((x) => x.score));
  const ts = stamps.length ? new Date(Math.max(...stamps)).toISOString() : list?.ok ? list.fetchedAt : new Date().toISOString();
  // Histórico próprio: um registro por pregão (só com todos os componentes, para a série ser comparável)
  const day = new Date(ts).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  if (comps.length === 6) await saveSnapshot(`fgb3:${day}`, { score, t: Date.parse(ts) });
  const rec = (await loadSnapshotsByPrefix<{ score: number; t: number }>("fgb3:", 90))
    .map((r) => ({ t: Number(r.body.t), v: Number(r.body.score) })).filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v));
  const today = { t: Date.parse(ts), v: score };
  const history = [...rec.filter((p) => new Date(p.t).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) !== day).reverse(), today];
  const back = (days: number) => {
    const target = today.t - days * 86400000;
    const p = [...history].reverse().find((h) => h.t <= target + 43200000 && h !== today);
    return p && today.t - p.t < (days + 4) * 86400000 ? p.v : undefined;
  };
  const previous = ([["Pregão anterior", history.length > 1 && today.t - history.at(-2)!.t < 5 * 86400000 ? history.at(-2)!.v : undefined], ["1 semana", back(7)], ["1 mês", back(30)]] as const)
    .filter(([, v]) => v !== undefined).map(([label, v]) => ({ label, score: v as number }));
  return {
    ok: true,
    data: {
      id: "b3", title: "Bolsa brasileira", subtitle: "Termômetro B3", score, zone: zoneOf(score), previous, history: history.length > 1 ? history : [], components: comps, of: 6,
      source: "Cálculo Monixing com Ibovespa (B3, via Yahoo Finance), brapi, dólar (PTAX do Banco Central e cotação à vista) e CDI (Banco Central)", sourceUrl: "/indicadores#termometro",
      asOf: ts,
    },
  };
}

export async function getSentiment() {
  const [b3, eua, cripto] = await Promise.all([getB3FearGreed(), getCnnFearGreed(), getCryptoFearGreed()]);
  return { b3, eua, cripto };
}
