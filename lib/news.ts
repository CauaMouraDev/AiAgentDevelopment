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
  // Cobertura ampliada para a newsletter: fiscal, cenário global, empresas, FIIs e cripto
  { url: GN("search?q=" + encodeURIComponent('(arcabouço fiscal OR "Banco Central" OR Haddad OR PIB OR "contas públicas" OR arrecadação) when:1d')), source: "Google News" },
  { url: GN("search?q=" + encodeURIComponent('(Fed OR "Wall Street" OR "S&P 500" OR petróleo OR China OR Treasuries) mercado when:1d')), source: "Google News" },
  { url: GN("search?q=" + encodeURIComponent('(balanço OR lucro OR dividendos OR IPO OR "fato relevante") ações B3 when:1d')), source: "Google News" },
  { url: GN("search?q=" + encodeURIComponent('("fundos imobiliários" OR FIIs OR IFIX OR bitcoin OR criptomoedas) when:1d')), source: "Google News" },
];

const TOPIC_RULES: Array<[NewsTopic, RegExp]> = [
  ["Cripto", /\b(cripto(?!grafi)\w*|bitcoin|btc|ethereum|ether|stablecoin|blockchain|solana)\b/i],
  ["Fundos imobiliários", /\b(fii|fiis|fundos? imobili\w+|fiagro|ifix)\b/i],
  ["Juros e inflação", /\b(selic|copom|juros|ipca|infla\w+|banco central|tesouro direto|renda fixa|cdi|cdb|lci|lca|deb[eê]ntures?|galípolo)\b/i],
  ["Câmbio e internacional", /\b(d[oó]lar|c[aâ]mbio|fed|wall street|nasdaq|s&p|china|eua|estados unidos|europa|trump|petr[oó]leo|brent)\b/i],
  ["Bolsa e empresas", /\b(ibovespa|bolsa|a[cç][oõ]es|b3|dividendos?|lucro|balan[cç]o|ipo|resultados?|[A-Z]{4}(3|4|11)\b)/i],
];

const ECONOMY = /\b(pib|economia|fiscal|arrecada\w+|desemprego|emprego|varejo|ind[uú]stria|investimentos?|mercado financeiro|or[cç]amento|haddad|durigan|tribut\w+|impostos?|al[ií]quota|cbs|ibs|startups?|unic[oó]rnio|aporte|energia|empresas?|neg[oó]cios?|bancos?|cr[eé]dito|fmi)\b/i;
/** Assuntos fora de finanças que os feeds gerais publicam (esporte, agenda, entretenimento). */
const OFF_TOPIC = /\b(onde assistir|futebol|champions league|campeonato|esportes?|jogos de hoje|novela|celebridades?|hor[oó]scopo)\b/i;

function classify(text: string): { topic: NewsTopic; relevant: boolean } {
  if (OFF_TOPIC.test(text)) return { topic: "Economia", relevant: false };
  for (const [topic, re] of TOPIC_RULES) if (re.test(text)) return { topic, relevant: true };
  return { topic: "Economia", relevant: ECONOMY.test(text) };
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
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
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
    next: { revalidate: 5 * 60 },
  });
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
      if (title.endsWith(` - ${publisher}`)) title = title.slice(0, -(publisher.length + 3));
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
        ...classify(`${title} ${summary} ${categories} ${section}`),
      },
    ];
  });
}

const normalizeTitle = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").slice(0, 70);

export type NewsResult = { items: NewsItem[]; failedSources: NewsSource[]; fetchedAt: string };

/** Notícias das últimas 72h, sem duplicatas, da mais recente para a mais antiga. */
export async function getNews(): Promise<NewsResult> {
  const results = await Promise.allSettled(FEEDS.map(fetchFeed));
  const failed = new Set<NewsSource>();
  const ok = new Set<NewsSource>();
  const all: NewsItem[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      ok.add(FEEDS[i].source);
      all.push(...r.value);
    } else {
      console.error("News feed failed", FEEDS[i].url, r.reason);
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
