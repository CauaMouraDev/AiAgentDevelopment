import Anthropic from "@anthropic-ai/sdk";
import { unstable_cache } from "next/cache";
import { MODEL } from "@/lib/agent/run";
import { groqComplete, hasGroq } from "@/lib/agent/groq";
import { fmtPct } from "@/lib/format";
import { getLiveSnapshot } from "@/lib/live-snapshot";
import { fmtTape, type LiveSnapshot } from "@/lib/live-types";
import { getNews, NEWS_TOPICS, type NewsItem } from "@/lib/news";

export type Newsletter = {
  date: string; // aaaa-mm-dd (horário de Brasília)
  markdown: string;
  generatedAt: string;
  sources: Array<{ title: string; url: string }>;
};

export function todayKeyBR(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
}

const NEWSLETTER_INSTRUCTIONS = `
Você é o editor da "Monixing Daily", a newsletter diária da Monixing ("Fix your pocket!"), consultoria de educação financeira.
Escreva em português do Brasil, tom jornalístico, claro e didático, para o investidor pessoa física.

Você recebe:
- <manchetes>: todas as notícias de mercado das últimas horas, cada uma com um código [N1], [N2]... , veículo, tema, horário, título e resumo.
- <dados>: números de mercado já conferidos (Banco Central, Tesouro Direto, Yahoo Finance, CoinGecko).

Escreva SOMENTE o corpo abaixo, em Markdown, entre 1.300 e 1.900 palavras (o título e o painel de números são inseridos pelo site):

## Resumo do dia
5 a 7 bullets com os fatos que mais movem o mercado hoje, cada um com o link da fonte.

## Brasil: economia e contas públicas
## Juros, inflação e renda fixa
## Câmbio e cenário internacional
## Bolsa e empresas
## Fundos imobiliários
## Cripto
Em cada uma dessas seções: cubra TODAS as manchetes do tema correspondente (agrupe as que tratam do mesmo assunto),
com 2 a 4 frases por assunto explicando o fato e por que importa para quem investe. Use os números de <dados> quando
ajudarem (ex.: Selic, CDI, dólar, Ibovespa, variação de ativos do radar, taxas do Tesouro). Se um tema não tiver
manchetes, escreva só: "Sem manchetes relevantes nas fontes hoje." e, se houver, comente os números de <dados>.

## O que acompanhar
3 a 5 bullets com próximos passos citados nas próprias manchetes (votações, decisões, divulgações). Não invente datas
nem eventos que não estejam nas manchetes; se não houver, escreva "Sem eventos citados nas fontes de hoje."

## Conceito do dia
Um conceito financeiro ligado a uma notícia do dia, explicado com um exemplo numérico simples, em texto corrido
(sem fórmulas LaTeX, sem colchetes). Se o exemplo tiver IR de renda fixa, use a tabela regressiva por dias corridos:
até 180 dias 22,5%; 181 a 360 dias 20%; 361 a 720 dias 17,5%; acima de 720 dias 15% (1 ano = 365 dias = 17,5%).
Compare sempre bruto com bruto ou líquido com líquido.

Regras obrigatórias:
- Cite as fontes SEMPRE no formato [Veículo](N12), usando o código da manchete entre parênteses (o site troca pelo link).
  Toda frase com fato de notícia termina com a citação. Nunca escreva URLs.
- O site confere o texto: frases com números, tickers ou siglas de ativos que não estejam nas manchetes ou nos dados são
  apagadas automaticamente. Não arredonde, não converta moedas e não calcule números novos (exceto no Conceito do dia).
- Não fale de ativos, empresas ou fundos que não apareçam nas manchetes ou nos dados.
- Use apenas fatos do título e do resumo das manchetes e números de <dados>. Não acrescente números, citações, nomes
  ou previsões que não estejam lá. Se faltar contexto, diga só o que a manchete informa.
- Não faça recomendação de compra ou venda nem projeção de preço. Variação de preço não é recomendação.
- Não repita o título da newsletter nem crie tabela com os números do painel (ele já é inserido pelo site).
- Termine com a linha: "_Conteúdo educacional gerado por IA a partir de fontes públicas. Não constitui recomendação de investimento._"
`.trim();

const TOPIC_SECTION: Record<string, string> = {
  Economia: "Brasil: economia e contas públicas",
  "Juros e inflação": "Juros, inflação e renda fixa",
  "Câmbio e internacional": "Câmbio e cenário internacional",
  "Bolsa e empresas": "Bolsa e empresas",
  "Fundos imobiliários": "Fundos imobiliários",
  Cripto: "Cripto",
};

/** Notícias das últimas 30h, até 9 por tema, na ordem de relevância de cada fonte. */
function selectHeadlines(items: NewsItem[]): NewsItem[] {
  const cutoff = Date.now() - 30 * 3600 * 1000;
  const fresh = items.filter((n) => n.relevant && new Date(n.publishedAt).getTime() >= cutoff);
  const out: NewsItem[] = [];
  for (const topic of NEWS_TOPICS) {
    out.push(
      ...fresh
        .filter((n) => n.topic === topic)
        .sort((a, b) => a.rank - b.rank || b.publishedAt.localeCompare(a.publishedAt))
        .slice(0, 9),
    );
  }
  return out.slice(0, 54);
}

const hhmm = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

const signed = (v: number | null) => (v === null ? "" : ` (${v > 0 ? "+" : ""}${fmtPct(v)})`);

/** Painel de números montado pelo próprio site (sem passar pelo modelo), com fonte e horário. */
function marketPanel(snap: LiveSnapshot): string {
  const get = (k: string) => snap.tape.find((t) => t.k === k);
  const row = (label: string, k: string, src: string) => {
    const it = get(k);
    return it ? `| ${label} | ${fmtTape(it)}${it.chg !== null ? signed(it.chg) : ""} | ${src} |` : null;
  };
  const rows = [
    row("Selic meta", "SELIC", "Banco Central"),
    row("CDI", "CDI", "Banco Central"),
    row("IPCA 12 meses", "IPCA", "Banco Central (IBGE)"),
    row("Dólar à vista", "USDBRL", "Yahoo Finance"),
    row("Euro", "EURBRL", "Yahoo Finance"),
    row("Ibovespa", "IBOV", "Yahoo Finance (atraso de 15 min)"),
    ...snap.term.tesouro.map((t) => `| ${t.name} | ${t.label} | Tesouro Direto${t.live ? "" : " (último fechamento)"} |`),
    ...snap.term.cripto.slice(0, 3).map((c) => {
      const it = get(c.sym);
      return it ? `| ${c.name} | ${fmtTape(it)}${signed(c.chg)} em 24h | CoinGecko |` : null;
    }),
  ].filter(Boolean);
  if (!rows.length) return "";
  return `## Painel do mercado\n\n| Indicador | Valor | Fonte |\n|---|---|---|\n${rows.join("\n")}\n\n_Valores de ${hhmm(snap.ts)} (horário de Brasília)._`;
}

/** Dados compactos para o modelo: só o que ele pode citar. */
function dataBlock(snap: LiveSnapshot) {
  const lines = snap.tape.map((t) => `${t.label}: ${fmtTape(t)}${t.chg !== null ? ` | variação ${t.chg > 0 ? "+" : ""}${fmtPct(t.chg)}` : ""}`);
  const tesouro = snap.term.tesouro.map((t) => `${t.name}: ${t.label}`);
  return [...lines, ...tesouro].join("\n");
}

async function generateGroq(prompt: string) {
  const out = await groqComplete({
    messages: [
      { role: "system", content: NEWSLETTER_INSTRUCTIONS },
      { role: "user", content: prompt },
    ],
    max_tokens: 6500,
    temperature: 0.1,
  });
  if (out.finishReason === "length") throw new Error("Newsletter cortada pelo limite de tamanho.");
  return out.text.trim();
}

async function generateAnthropic(prompt: string) {
  const message = await new Anthropic().beta.messages
    .stream({
      model: MODEL,
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: [{ type: "text", text: NEWSLETTER_INSTRUCTIONS }],
      messages: [{ role: "user", content: prompt }],
    })
    .finalMessage();
  if (message.stop_reason === "refusal") throw new Error("Geração da newsletter recusada pelo modelo.");
  if (message.stop_reason === "max_tokens") throw new Error("Newsletter cortada pelo limite de tamanho.");
  return message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

const NUM = /\d+(?:[.,]\d+)*/g;
const TICKER = /\b[A-Z]{4}\d{1,2}\b|\(([A-Z][A-Z0-9]{2,5})\)/g;
const normNum = (n: string) => n.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".").replace(/\.0+$/, "");

/**
 * Checagem automática: remove frases com números ou códigos de ativos que não aparecem nas manchetes
 * nem nos dados enviados ao modelo. "Conceito do dia" fica de fora (o exemplo numérico é didático).
 */
function factCheck(body: string, allowedText: string): { text: string; removed: number } {
  const allowedNums = new Set((allowedText.match(NUM) ?? []).map(normNum));
  const okNum = (n: string) => {
    const v = normNum(n);
    if (allowedNums.has(v)) return true;
    const i = Number(v);
    return Number.isInteger(i) && (i <= 10 || (i >= 2020 && i <= 2030));
  };
  const okTicker = (t: string) => allowedText.includes(t);
  const sentenceOk = (sentence: string) => {
    const plain = sentence.replace(/\(\s*\[?N\d+\]?\s*\)|\[N\d+\]/g, "");
    for (const n of plain.match(NUM) ?? []) if (!okNum(n)) return false;
    for (const m of plain.matchAll(TICKER)) if (!okTicker(m[1] ?? m[0])) return false;
    return true;
  };

  let removed = 0;
  let inConcept = false;
  const out: string[] = [];
  for (const line of body.split("\n")) {
    if (/^#{1,3}\s/.test(line)) {
      inConcept = /conceito do dia/i.test(line);
      out.push(line);
      continue;
    }
    if (inConcept || !line.trim() || line.startsWith("|") || line.startsWith("_")) {
      out.push(line);
      continue;
    }
    const bullet = line.match(/^(\s*(?:[-*]|\d+\.)\s+)/)?.[1] ?? "";
    const content = line.slice(bullet.length);
    const sentences = content.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ"“(])/);
    const kept = sentences.filter((x) => {
      const ok = sentenceOk(x);
      if (!ok) removed++;
      return ok;
    });
    if (kept.length) out.push(bullet + kept.join(" "));
  }
  return { text: out.join("\n").replace(/\n{3,}/g, "\n\n"), removed };
}

async function generate(date: string): Promise<Newsletter> {
  const [news, snap] = await Promise.all([getNews().catch(() => null), getLiveSnapshot()]);
  const headlines = news ? selectHeadlines(news.items) : [];
  const codes = new Map(headlines.map((n, i) => [`N${i + 1}`, n]));

  const headlinesBlock = headlines.length
    ? headlines
        .map((n, i) => `[N${i + 1}] ${n.publisher} | ${TOPIC_SECTION[n.topic] ?? n.topic} | ${hhmm(n.publishedAt)} | ${n.title}${n.summary ? ` — ${n.summary.slice(0, 170)}` : ""}`)
        .join("\n")
    : "Manchetes indisponíveis hoje: nas seções de notícias escreva 'Notícias indisponíveis nas fontes hoje.'";

  const prompt =
    `Escreva a edição de ${date}.\n\n<manchetes>\n${headlinesBlock}\n</manchetes>\n\n<dados horario="${hhmm(snap.ts)}">\n${dataBlock(snap)}\n</dados>`;

  let body = hasGroq() ? await generateGroq(prompt) : await generateAnthropic(prompt);
  if (!body) throw new Error("Newsletter vazia.");

  const checked = factCheck(body, `${prompt}\n${marketPanel(snap)}`);
  if (checked.removed) console.info(`Newsletter ${date}: ${checked.removed} frase(s) removida(s) pela checagem de números.`);
  body = checked.text;

  // Troca os códigos de citação pelos links reais (aceita [Veículo](N12), 【Veículo】(N12), (N12) e [N12])
  // e remove links que não vieram das manchetes. O nome do veículo vem sempre da própria manchete.
  const cited = new Map<string, string>();
  const link = (code: string) => {
    const n = codes.get(code);
    if (!n) return "";
    cited.set(n.link, `${n.publisher}: ${n.title}`);
    return ` ([${n.publisher}](${n.link}))`;
  };
  body = body
    .replace(/\s*(?:\[[^\]\n]{1,60}\]|【[^】\n]{1,60}】)\s*\(\s*\[?(N\d+)\]?\s*\)/g, (_m, code: string) => link(code))
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, label: string, url: string) =>
      headlines.some((n) => n.link === url) ? m : label,
    )
    .replace(/\s*[(\[【]\s*(N\d+)\s*[)\]】]/g, (_m, code: string) => link(code))
    .replace(/\)\)\s*\(\[/g, "), [")
    .replace(/\)\)\s*([.,;])/g, "))$1")
    .replace(/^#\s.*\n+/, "")
    // Fórmulas em LaTeX viram texto simples
    .replace(/^\s*\\?[[\]]\s*$/gm, "")
    .replace(/\\times/g, "×")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "$1 / $2")
    .replace(/\\[ ,;]/g, " ")
    // Junta fontes repetidas na mesma citação: ([A](x), [A](x), [B](y)) -> ([A](x), [B](y))
    .replace(/\)\),\s*\(\[/g, "), [")
    .replace(/\((\[[^\]]+\]\([^)]+\)(?:,\s*\[[^\]]+\]\([^)]+\))+)\)/g, (_m, group: string) => {
      const parts = group.match(/\[[^\]]+\]\([^)]+\)/g) ?? [];
      return `(${[...new Set(parts)].join(", ")})`;
    });

  const title = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full", timeZone: "America/Sao_Paulo" }).format(new Date(`${date}T12:00:00-03:00`));
  const markdown = `# Monixing Daily — ${title}\n\n${marketPanel(snap)}\n\n${body}`;

  return {
    date,
    markdown,
    generatedAt: new Date().toISOString(),
    sources: [...cited].slice(0, 60).map(([url, title]) => ({ url, title })),
  };
}

const inflight = new Map<string, Promise<Newsletter>>();
let lastFailure = 0;
const FAILURE_COOLDOWN_MS = 10 * 60 * 1000;

/**
 * Newsletter do dia, gerada uma vez e mantida no cache de dados do Next.js por 24h.
 * O agendamento diário (vercel.json -> /api/newsletter) aquece o cache logo cedo.
 * Gerações simultâneas na mesma instância são unificadas, e após uma falha
 * novas tentativas aguardam 10 minutos para não gerar chamadas repetidas à API.
 */
export function getDailyNewsletter(date = todayKeyBR()): Promise<Newsletter> {
  const running = inflight.get(date);
  if (running) return running;
  if (Date.now() - lastFailure < FAILURE_COOLDOWN_MS) {
    return Promise.reject(new Error("Geração da newsletter em espera após falha recente."));
  }
  const p = unstable_cache(() => generate(date), ["monixing-newsletter-v5", date], {
    revalidate: 60 * 60 * 24,
    tags: ["newsletter"],
  })()
    .catch((err) => {
      lastFailure = Date.now();
      throw err;
    })
    .finally(() => inflight.delete(date));
  inflight.set(date, p);
  return p;
}
