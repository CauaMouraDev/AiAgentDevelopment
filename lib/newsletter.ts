import Anthropic from "@anthropic-ai/sdk";
import { unstable_cache } from "next/cache";
import { MODEL } from "@/lib/agent/run";
import { groqComplete, hasGroq } from "@/lib/agent/groq";
import { closeEdition, dailyConcept } from "@/lib/daily-concept";
import { fmtPct } from "@/lib/format";
import { getLiveSnapshot } from "@/lib/live-snapshot";
import { fmtTape, type LiveSnapshot } from "@/lib/live-types";
import { dropUncited, factCheck, isExplainer, linkSources, plainText, polish, wholeSections } from "@/lib/newsletter-check";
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

Escreva SOMENTE o corpo abaixo, em Markdown, entre 800 e 1.400 palavras (o título, o painel de números, o "Conceito do dia" e o aviso final são inseridos pelo site):

## Resumo do dia
5 a 7 bullets com os fatos que mais movem o mercado hoje, cada um com o link da fonte.

## Brasil: economia e contas públicas
## Juros, inflação e renda fixa
## Câmbio e cenário internacional
## Bolsa e empresas
## Fundos imobiliários
## Cripto
Em cada uma dessas seções: cubra TODAS as manchetes do tema correspondente (agrupe as que tratam do mesmo assunto),
com 1 ou 2 frases por assunto dizendo o fato que a manchete informa, e só ele. Use os números de <dados> quando
ajudarem (ex.: Selic, CDI, dólar, Ibovespa, variação de ativos do radar, taxas do Tesouro). Se um tema não tiver
manchetes, escreva só: "Sem manchetes relevantes nas fontes hoje." e, se houver, comente os números de <dados>.

## O que acompanhar
3 a 5 bullets com próximos passos citados nas próprias manchetes (votações, decisões, divulgações). Cada bullet cita a
manchete de onde saiu; bullet sem citação é apagado. Não invente datas nem eventos; se não houver, escreva "Sem eventos citados nas fontes de hoje."

Regras obrigatórias:
- Cite as fontes SEMPRE no formato [Veículo](N12), usando o código da manchete entre parênteses (o site troca pelo link).
  Toda frase com fato de notícia termina com a citação. Nunca escreva URLs.
- O site confere o texto: frases com números, tickers ou siglas de ativos que não estejam nas manchetes ou nos dados são
  apagadas automaticamente. Não arredonde, não converta moedas e não calcule números novos, nem como exemplo.
- Não fale de ativos, empresas ou fundos que não apareçam nas manchetes ou nos dados.
- Use apenas fatos do título e do resumo das manchetes e números de <dados>. Não acrescente números, citações, nomes
  ou previsões que não estejam lá. Não acrescente cargos nem títulos a pessoas (ex.: "presidente", "ex-ministro")
  se a manchete não os trouxer. Se faltar contexto, diga só o que a manchete informa.
- Variação nominal não é real: só escreva "em termos reais" junto do número que a fonte chama de real. Se ela compara
  o número com a inflação, mantenha a comparação.
- A citação vai no fim da frase, nunca no meio ("citado em..."). Não escreva o horário dos dados.
- Não interprete: nada de "o que pode...", "reforçando...", "indicando...". Não elogie nem critique ativos.
- Não transforme possibilidade em fato ("pode subir" não é "vai subir"). Não abra siglas: escreva como na manchete.
- Nomes próprios que não estejam nas manchetes ou nos dados também fazem a frase ser apagada.
- Não faça recomendação de compra ou venda nem projeção de preço. Variação de preço não é recomendação.
- Não repita o título da newsletter nem crie tabela com os números do painel (ele já é inserido pelo site).
- Termine em "O que acompanhar": não escreva conceito, exemplo de cálculo nem aviso final.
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
  const fresh = items.filter((n) => n.relevant && (n.summary || !isExplainer(n.title)) && new Date(n.publishedAt).getTime() >= cutoff);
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
  const ask = (extra = "") =>
    groqComplete({
      messages: [
        { role: "system", content: NEWSLETTER_INSTRUCTIONS },
        { role: "user", content: prompt + extra },
      ],
      max_tokens: 6500,
      temperature: 0.1,
    });
  const first = await ask();
  if (first.finishReason !== "length") return first.text.trim();
  // Bateu no limite de tamanho: aproveita as seções completas ou tenta uma vez uma edição mais curta
  const usable = wholeSections(first.text);
  if (usable) return usable;
  const second = await ask("\n\nIMPORTANTE: no máximo 700 palavras. Uma frase curta por assunto, só os assuntos principais.");
  const text = second.finishReason === "length" ? wholeSections(second.text) : second.text.trim();
  if (!text) throw new Error("Newsletter cortada pelo limite de tamanho.");
  return text;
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

async function generate(date: string): Promise<Newsletter> {
  const [news, snap] = await Promise.all([getNews().catch(() => null), getLiveSnapshot()]);
  const headlines = news ? selectHeadlines(news.items) : [];
  const codes = new Map(headlines.map((n, i) => [`N${i + 1}`, n]));

  const headlinesBlock = headlines.length
    ? headlines
        .map((n, i) => `[N${i + 1}] ${n.publisher} | ${TOPIC_SECTION[n.topic] ?? n.topic} | ${hhmm(n.publishedAt)} | ${n.title}${n.summary ? ` — ${n.summary}` : ""}`)
        .join("\n")
    : "Manchetes indisponíveis hoje: nas seções de notícias escreva 'Notícias indisponíveis nas fontes hoje.'";

  const prompt =
    `Escreva a edição de ${date}.\n\n<manchetes>\n${headlinesBlock}\n</manchetes>\n\n<dados horario="${hhmm(snap.ts)}">\n${dataBlock(snap)}\n</dados>`;

  let body = hasGroq() ? await generateGroq(prompt) : await generateAnthropic(prompt);
  if (!body) throw new Error("Newsletter vazia.");

  const checked = factCheck(plainText(body), `${prompt}\n${marketPanel(snap)}`);
  if (checked.removed) console.info(`Newsletter ${date}: ${checked.removed} frase(s) removida(s) pela checagem de números.`);
  body = checked.text;

  const linked = linkSources(dropUncited(body, new Set(codes.keys())), codes);
  const cited = linked.cited;
  body = linked.text;

  // O conceito do dia e suas contas são do site, nunca da IA
  const rate = (k: string) => {
    const v = snap.tape.find((t) => t.k === k)?.v;
    return typeof v === "number" ? v / 100 : null;
  };
  const newsText = headlines.map((n) => n.title).join("\n");
  body = closeEdition(body, dailyConcept(date, newsText, { cdi: rate("CDI"), ipca: rate("IPCA") }));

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
  const p = unstable_cache(() => generate(date), ["monixing-newsletter-v10", date], {
    revalidate: 60 * 60 * 24,
    tags: ["newsletter"],
  })()
    .then((n) => ({ ...n, markdown: polish(n.markdown) }))
    .catch((err) => {
      lastFailure = Date.now();
      throw err;
    })
    .finally(() => inflight.delete(date));
  inflight.set(date, p);
  return p;
}
