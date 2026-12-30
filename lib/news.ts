import { XMLParser } from "fast-xml-parser";

/**
 * Agregador de notícias por RSS: Google News, InfoMoney e Bloomberg Línea.
 * Exibimos apenas título, resumo curto, fonte, data e link para a matéria original.
 */

import { NEWS_TOPICS, type NewsItem, type NewsSource, type NewsTopic } from "./news-types";

export { NEWS_TOPICS, type NewsItem, type NewsSource, type NewsTopic };

type Feed = { url: string; source: NewsSource };

const GN = (path: string) => `https://news.google.com/rss/${path}${path.includes("?") ? "&" : "?"}hl=pt-BR&gl=BR&ceid=BR:pt-419`;

const FEEDS: Feed[] = [
  { url: "https://www.infomoney.com.br/feed/", source: "InfoMoney" },
  { url: "https://www.infomoney.com.br/feed/?paged=2", source: "InfoMoney" },
  { url: "https://www.bloomberglinea.com.br/arc/outboundfeeds/rss/?outputType=xml", source: "Bloomberg Línea" },
  // Editoria "Negócios" do Google News Brasil
  { url: GN("topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FuQjBHZ0pDVWlnQVAB"), source: "Google News" },
  { url: GN("search?q=" + encodeURIComponent('(Ibovespa OR Selic OR Copom OR IPCA OR dólar OR "Tesouro Direto") when:1d')), source: "Google News" },
  // Cobertura ampliada para a newsletter (fiscal e cenário global; empresas, FIIs e cripto), em 2 buscas em vez de 4
  // para o Google News não recusar por excesso de pedidos (HTTP 429).
  { url: GN("search?q=" + encodeURIComponent('(arcabouço fiscal OR "Banco Central" OR Haddad OR PIB OR "contas públicas" OR Fed OR "Wall Street" OR petróleo OR China) when:1d')), source: "Google News" },
  { url: GN("search?q=" + encodeURIComponent('(balanço OR lucro OR dividendos OR IPO OR "fato relevante" OR "fundos imobiliários" OR IFIX OR bitcoin) when:1d')), source: "Google News" },
];

const isGN = (f: Feed) => f.source === "Google News";
/** O Google News limita pedidos por IP: guardamos cada feed por 30 min (os outros, 5 min). */
const REVALIDATE = (f: Feed) => (isGN(f) ? 30 * 60 : 5 * 60);

/**
 * Pausa depois de um "Too Many Requests" do Google News: nesse intervalo não pedimos de novo e usamos
 * a última leitura boa de cada feed (se esta instância tiver uma). Respeita o Retry-After quando vem.
 */
let gnPausedUntil = 0;
const lastGood = new Map<string, { at: number; items: NewsItem[] }>();
const STALE_MAX = 6 * 3600 * 1000;

class RateLimited extends Error {}

async function fetchFeedSafe(feed: Feed): Promise<NewsItem[]> {
  const stale = () => {
    const g = lastGood.get(feed.url);
    return g && Date.now() - g.at < STALE_MAX ? g.items : null;
  };
  if (isGN(feed) && Date.now() < gnPausedUntil) {
    const s = stale();
    if (s) return s;
    throw new RateLimited("Google News em pausa após HTTP 429");
  }
  try {
    const items = await fetchFeed(feed);
    lastGood.set(feed.url, { at: Date.now(), items });
    return items;
  } catch (e) {
    if (e instanceof RateLimited && isGN(feed)) {
      const s = stale();
      if (s) return s;
    }
    throw e;
  }
}

/** Regras em texto minúsculo e sem acentos (o \b do JavaScript não reconhece letras acentuadas). */
const TOPIC_RULES: Array<[NewsTopic, RegExp]> = [
  ["Cripto", /\b(cripto(?!grafi)[a-z]*|bitcoin|btc|ethereum|ether|stablecoins?|blockchain|solana|binance|tether|usdt)\b/],
  ["Fundos imobiliários", /\b(fii|fiis|fundos? imobiliarios?|fiagro|ifix)\b/],
  ["Juros e inflação", /\b(selic|copom|juros|ipca|ipc-s|igp-m|inflac[a-z]*|banco central|tesouro direto|renda fixa|cdi|cdbs?|lcis?|lcas?|debentures?|galipolo|boletim focus)\b/],
  // Países e líderes sozinhos (EUA, China, Trump…) não bastam: ver WORLD e MARKET_CONTEXT abaixo.
  ["Câmbio e internacional", /\b(dolar|cambio|yuan|euro|iene|fed|wall street|nasdaq|s&p|dow jones|petroleo|brent|treasur[a-z]*)\b/],
  // Só termos de mercado: "ações" e "resultado" sozinhos aparecem em política ("ações do governo", "resultado da eleição")
  ["Bolsa e empresas", /\b(ibovespa|bolsas? de valores|bolsa (brasileira|paulista|sobe|cai|fecha|abre|opera|recua|avanca|renova)|acoes (da|do|de|na|em) (bolsa|b3|empresas?|companhias?|bancos?|varejistas?|petroleiras?|siderurgicas?)|acoes (sobem|caem|disparam|despencam|recuam|avancam|lideram)|b3|dividendos?|jcp|juros sobre capital proprio|lucro liquido|lucro (trimestral|anual|recorde)|balanco (trimestral|anual|do \d)|ipo|oferta (publica|de acoes)|resultados? (trimestra[a-z]*|financeiros?|do \d+o? tri[a-z]*)|fato relevante|recompra de acoes|valor de mercado)\b/],
];
/** Código de negociação (sensível a maiúsculas, no texto original). */
const TICKER = /\b([A-Z]{4})(3|4|5|6|11)\b/g;
/** Units e ETFs com final 11 que não são FIIs. */
const NOT_FII = new Set(["TAEE", "SANB", "KLBN", "ALUP", "ENGI", "SAPR", "BPAC", "BOVA", "BOVV", "IVVB", "SMAL", "HASH", "DIVO", "NASD", "GOLD", "XINA", "BRAX", "ECOO", "SPXI", "TRPL", "BBSE", "IGTI", "RNEW", "STBP", "AZEV", "CPLE"]);
const FII_HINT = /\b(dividendos?|rendimentos?|yield|cotistas?|emissao|aluguel|imoveis?|galpao|galpoes|lajes|salas|shopping|cri)\b/;

const ECONOMY = /\b(pib|economia|fiscal|arrecada[a-z]*|desemprego|emprego|varejo|industria|investimentos?|mercado financeiro|orcamento|haddad|durigan|tribut[a-z]*|impostos?|aliquota|cbs|ibs|startups?|unicornio|aporte|energia|empresas?|negocios?|bancos?|credito|fmi|big techs?)\b/;
/** Política sem efeito direto em mercado: só entra se também tiver termo econômico (aí vai para "Economia"). */
const POLITICS = /\b(stf|supremo|congresso|senado|camara dos deputados|deputad[oa]s?|senador[a]?e?s?|eleic[a-z]*|eleitora[a-z]*|partido|cpi|policia federal|pf|prisao|preso|inquerito|julgamento|ministro do stf|candidat[a-z]*|governador[a]?|prefeit[a-z]*|vereador[a-z]*|camara municipal|secretaria (municipal|estadual)|obras|ataques?|bombardei[a-z]*|militar(es)?|guerra|conflito|mortos?|feridos?)\b/;
/**
 * Notícia internacional só entra se falar de mercado: "EUA atacam Cuba" fica de fora;
 * "China corta juros" ou "Trump anuncia tarifas" entram.
 */
const WORLD = /\b(china|chines[a-z]*|eua|estados unidos|europa|europe[a-z]*|trump|japao|russia|ucrania|israel|cuba|venezuela|argentina)\b/;
const MARKET_CONTEXT = /\b(tarifas?|taxa[cs]ao|comercio|comercial|exporta[a-z]*|importa[a-z]*|mercados?|economi[a-z]*|pib|investidores|bolsas?|acoes|juros|inflac[a-z]*|dolar|petroleo|sanc(ao|oes) economicas?|commodit[a-z]*|cambio|divida|deficit|recessao|crescimento economico|bancos? centra(l|is)|empregos?|desemprego|minerio|soja)\b/;
/** Termos econômicos fortes: valem mesmo numa manchete de política ou de governo local. Ficam de fora palavras genéricas ("investimentos", "empresas", "energia", "obras"). */
const ECONOMY_STRONG = /\b(pib|economia|fiscal|arrecada[a-z]*|desemprego|orcamento|tribut[a-z]*|impostos?|aliquota|cbs|ibs|mercado financeiro|credito|fmi|divida publica|contas publicas|haddad|durigan)\b/;
/** Assuntos fora de finanças que os feeds gerais publicam (esporte, agenda, entretenimento). */
const OFF_TOPIC = /\b(onde assistir|futebol|champions league|campeonato|esportes?|jogos de hoje|novela|celebridades?|horoscopo)\b/;
/** Manchete em inglês (alguns veículos estrangeiros aparecem na busca em português). */
const EN = /\b(the|and|of|to|on|in|with|for|after|hits|as|its|is)\b/g;
const PT = /\b(de|da|do|das|dos|e|em|com|para|que|o|a|os|as|no|na|ao|se|por)\b/g;
const isEnglish = (title: string) => (title.toLowerCase().match(EN)?.length ?? 0) >= 2 && (title.toLowerCase().match(PT)?.length ?? 0) === 0;

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Tema pelo primeiro assunto citado (o título manda; resumo e categorias só desempatam quando o título não diz nada). */
function topicOf(raw: string): { topic: NewsTopic; at: number } | null {
  const t = plain(raw);
  let best: { topic: NewsTopic; at: number } | null = null;
  for (const [topic, re] of TOPIC_RULES) {
    const m = re.exec(t);
    // Cripto é o tema mais específico: se aparece, prevalece (ex.: "Banco Central cria regras para criptomoedas")
    if (m && (!best || m.index < best.at || topic === "Cripto")) best = { topic, at: topic === "Cripto" ? -1 : m.index };
  }
  for (const m of raw.matchAll(TICKER)) {
    const fii = m[2] === "11" && !NOT_FII.has(m[1]) && FII_HINT.test(t);
    const topic: NewsTopic = fii ? "Fundos imobiliários" : "Bolsa e empresas";
    if (!best || m.index! < best.at || (fii && best.topic === "Bolsa e empresas")) best = { topic, at: m.index! };
  }
  return best;
}

export function classify(title: string, rest: string): { topic: NewsTopic; relevant: boolean } {
  const all = `${title} ${rest}`;
  if (OFF_TOPIC.test(plain(all)) || isEnglish(title)) return { topic: "Economia", relevant: false };
  const hit = topicOf(title) ?? topicOf(rest);
  const tickerInTitle = new RegExp(TICKER.source).test(title);
  const t = plain(title);
  // Manchete política, de governo local ou de conflito: só entra se citar ativo ou termo de mercado no próprio título,
  // ou um termo econômico forte (PIB, impostos, orçamento…). "Prefeitura faz balanço de obras e investimentos" fica de fora.
  if (POLITICS.test(t) && !tickerInTitle && (!hit || hit.topic === "Bolsa e empresas") && !topicOf(title)) {
    return { topic: "Economia", relevant: ECONOMY_STRONG.test(t) || (WORLD.test(t) && MARKET_CONTEXT.test(t)) };
  }
  if (hit) return { topic: hit.topic, relevant: true };
  // Internacional sem assunto de mercado (ex.: ataque, eleição, diplomacia) não é notícia de finanças.
  if (WORLD.test(t)) return { topic: "Câmbio e internacional", relevant: MARKET_CONTEXT.test(plain(all)) };
  return { topic: "Economia", relevant: ECONOMY.test(t) || ECONOMY_STRONG.test(plain(all)) };
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text", cdataPropName: false });

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#8217;|&apos;/g, "’")
    .replace(/&#8216;/g, "‘")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;/g, "–")
    .replace(/&#8230;/g, "…")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/\s+/g, " ")
    .trim();

const text = (v: unknown): string => {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (v && typeof v === "object" && "#text" in v) return String((v as Record<string, unknown>)["#text"]);
  return "";
};

function truncate(s: string, max: number) {
  return s.length <= max ? s : s.slice(0, s.lastIndexOf(" ", max)).replace(/[,.;:]$/, "") + "…";
}

async function fetchFeed(feed: Feed): Promise<NewsItem[]> {
  const res = await fetch(feed.url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; MonixingNews/1.0)", Accept: "application/rss+xml, application/xml" },
    signal: AbortSignal.timeout(10_000),
    next: { revalidate: REVALIDATE(feed) },
  });
  if (res.status === 429 || res.status === 503) {
    const retry = Number(res.headers.get("retry-after"));
    if (isGN(feed)) gnPausedUntil = Date.now() + (Number.isFinite(retry) && retry > 0 ? Math.min(retry, 3600) * 1000 : 20 * 60 * 1000);
    throw new RateLimited(`HTTP ${res.status}`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = parser.parse(await res.text());
  const raw = xml?.rss?.channel?.item;
  const items: Array<Record<string, unknown>> = Array.isArray(raw) ? raw : raw ? [raw] : [];

  return items.flatMap((it, rank) => {
    let title = decode(text(it.title));
    const link = text(it.link).trim();
    const date = new Date(text(it.pubDate));
    if (!title || !link.startsWith("http") || Number.isNaN(date.getTime())) return [];

    let publisher: string = feed.source;
    let summary = "";
    if (feed.source === "Google News") {
      publisher = decode(text(it.source)) || "Google News";
      // Títulos do Google News terminam com " - Veículo"
      while (title.endsWith(` - ${publisher}`)) title = title.slice(0, -(publisher.length + 3));
    } else {
      summary = truncate(decode(text(it.description)).replace(/\s*The post .* appeared first on .*$/i, ""), 220);
    }

    const categories = ([] as unknown[]).concat(it.category ?? []).map(text).join(" ");
    const section = feed.source === "Bloomberg Línea" ? new URL(link).pathname.split("/")[1] ?? "" : "";

    return [
      {
        id: link,
        title,
        link,
        source: feed.source,
        publisher,
        publishedAt: date.toISOString(),
        summary,
        rank,
        ...classify(title, `${summary} ${categories} ${section}`),
      },
    ];
  });
}

const normalizeTitle = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").slice(0, 70);

export type NewsResult = { items: NewsItem[]; failedSources: NewsSource[]; fetchedAt: string };

/** Notícias das últimas 72h, sem duplicatas, da mais recente para a mais antiga. */
export async function getNews(): Promise<NewsResult> {
  // Feeds do Google News um depois do outro (os demais em paralelo): rajadas simultâneas disparam o 429.
  const gnFeeds = FEEDS.filter(isGN);
  const gnRun = (async () => {
    const out: PromiseSettledResult<NewsItem[]>[] = [];
    for (const f of gnFeeds) out.push(await fetchFeedSafe(f).then((v) => ({ status: "fulfilled" as const, value: v }), (reason) => ({ status: "rejected" as const, reason })));
    return out;
  })();
  const [others, gn] = await Promise.all([Promise.allSettled(FEEDS.filter((f) => !isGN(f)).map(fetchFeedSafe)), gnRun]);
  const byUrl = new Map<string, PromiseSettledResult<NewsItem[]>>();
  FEEDS.filter((f) => !isGN(f)).forEach((f, i) => byUrl.set(f.url, others[i]));
  gnFeeds.forEach((f, i) => byUrl.set(f.url, gn[i]));
  const results = FEEDS.map((f) => byUrl.get(f.url)!);
  const failed = new Set<NewsSource>();
  const ok = new Set<NewsSource>();
  const all: NewsItem[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      ok.add(FEEDS[i].source);
      all.push(...r.value);
    } else {
      const why = r.reason instanceof Error ? r.reason.message : String(r.reason);
      // Pausa por 429 é esperada e já tratada: aviso curto, sem pilha de erro.
      if (r.reason instanceof RateLimited) console.warn("News feed rate-limited", FEEDS[i].source, why);
      else console.error("News feed failed", FEEDS[i].url, why);
      failed.add(FEEDS[i].source);
    }
  });

  const cutoff = Date.now() - 72 * 3600 * 1000;
  const seen = new Set<string>();
  const items = all
    .filter((n) => n.relevant && new Date(n.publishedAt).getTime() >= cutoff)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .filter((n) => {
      const key = normalizeTitle(n.title);
      if (seen.has(key) || seen.has(n.link)) return false;
      seen.add(key);
      seen.add(n.link);
      return true;
    });

  return { items, failedSources: [...failed].filter((s) => !ok.has(s)), fetchedAt: new Date().toISOString() };
}

/**
 * Manchetes de destaque: só notícias de mercado/economia das últimas 36h, na ordem editorial
 * de cada fonte (o Google News ordena por relevância), alternando entre as fontes
 * e com no máximo 2 por tema para variar o conteúdo.
 */
export function pickHeadlines(items: NewsItem[], count: number): NewsItem[] {
  const cutoff = Date.now() - 36 * 3600 * 1000;
  const bySource = new Map<NewsSource, NewsItem[]>();
  for (const n of items) {
    if (!n.relevant || new Date(n.publishedAt).getTime() < cutoff) continue;
    bySource.set(n.source, [...(bySource.get(n.source) ?? []), n]);
  }
  // Google News primeiro: a ordem do feed dele reflete a relevância da notícia, não só o horário.
  const ORDER: NewsSource[] = ["Google News", "Bloomberg Línea", "InfoMoney"];
  const queues = ORDER.filter((s) => bySource.has(s)).map((s) => bySource.get(s)!.sort((a, b) => a.rank - b.rank));

  const picked: NewsItem[] = [];
  const perTopic = new Map<string, number>();
  for (let pass = 0; pass < 2 && picked.length < count; pass++) {
    let progressed = true;
    while (picked.length < count && progressed) {
      progressed = false;
      for (const q of queues) {
        const idx = q.findIndex((n) => !picked.includes(n) && (pass === 1 || (perTopic.get(n.topic) ?? 0) < 2));
        if (idx === -1 || picked.length >= count) continue;
        const n = q[idx];
        picked.push(n);
        perTopic.set(n.topic, (perTopic.get(n.topic) ?? 0) + 1);
        progressed = true;
      }
    }
  }
  return picked;
}
