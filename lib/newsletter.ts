import Anthropic from "@anthropic-ai/sdk";
import { unstable_cache } from "next/cache";
import { RADAR } from "@/content/radar";
import { MODEL } from "@/lib/agent/run";
import { groqComplete, hasGroq } from "@/lib/agent/groq";
import { SYSTEM_PROMPT } from "@/lib/agent/system-prompt";
import { getCryptoQuotes, getMacroIndicators, getQuotes } from "@/lib/market";
import { getNews, pickHeadlines } from "@/lib/news";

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
Você agora escreve a newsletter diária "Monixing Daily" para o site da Monixing ("Fix your pocket!").

Formato (Markdown, entre 500 e 800 palavras):
# Monixing Daily - <data por extenso>
## Resumo do dia (3 a 5 bullets)
## As maiores notícias (as 5 a 7 manchetes mais importantes do bloco MANCHETES, cada uma com 1 ou 2 frases
   explicando por que importa para o investidor e o link no formato [Veículo](url))
## Juros e inflação (Selic, CDI, IPCA e o que isso significa para a renda fixa)
## Bolsa e FIIs (movimentos dos ativos do radar - variação de preço não é recomendação)
## Cripto
## Conceito do dia (um indicador financeiro explicado de forma simples, com exemplo numérico)

Regras adicionais:
- Use APENAS os números do bloco DADOS DE MERCADO e os fatos do bloco MANCHETES (título e resumo); cite a fonte e a data.
- Não acrescente às notícias fatos, números ou citações que não estejam no título ou no resumo. Se faltar contexto,
  diga apenas o que a manchete informa.
- Priorize manchetes sobre juros, inflação, bolsa, câmbio, fiscal e grandes empresas; ignore assuntos sem relação com investimentos.
- Se um dado estiver indisponível, escreva "dado indisponível" - nunca estime.
- Não faça recomendação de compra ou venda nem projeções de preço.
- Termine com: "_Conteúdo educacional. Não constitui recomendação de investimento._"
- Responda apenas com a newsletter, sem comentários antes ou depois.
`.trim();

async function generateGroq(userPrompt: string) {
  const out = await groqComplete({
    messages: [
      { role: "system", content: `${SYSTEM_PROMPT}\n\n${NEWSLETTER_INSTRUCTIONS}` },
      { role: "user", content: userPrompt },
    ],
    max_tokens: 6000,
    temperature: 0.3,
  });
  if (out.finishReason === "length") throw new Error("Newsletter cortada pelo limite de tamanho.");
  return out.text.trim();
}

async function generateAnthropic(userPrompt: string) {
  const message = await new Anthropic().beta.messages
    .stream({
      model: MODEL,
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: [
        { type: "text", text: SYSTEM_PROMPT },
        { type: "text", text: NEWSLETTER_INSTRUCTIONS },
      ],
      messages: [{ role: "user", content: userPrompt }],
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
  const [news, macro, stocks, fiis, crypto] = await Promise.all([
    getNews().catch(() => null),
    getMacroIndicators(),
    getQuotes(RADAR.acoes.map((a) => a.ticker)),
    getQuotes(RADAR.fiis.map((a) => a.ticker)),
    getCryptoQuotes(RADAR.cripto.map((c) => c.id)),
  ]);
  const marketData = JSON.stringify({ macro, acoes: stocks, fiis, cripto: crypto }, null, 1);
  const headlines = news ? pickHeadlines(news.items, 20) : [];
  const headlinesBlock = headlines.length
    ? headlines
        .map((n, i) => `${i + 1}. [${n.publisher}] ${n.title}${n.summary ? ` — ${n.summary}` : ""} (${n.publishedAt}) ${n.link}`)
        .join("\n")
    : "Manchetes indisponíveis hoje: escreva 'notícias indisponíveis' na seção de notícias.";

  const userPrompt =
    `Escreva a newsletter de ${date}.\n\n` +
    `<manchetes fontes="InfoMoney, Bloomberg Línea e Google News">\n${headlinesBlock}\n</manchetes>\n\n` +
    `<dados_de_mercado>\n${marketData}\n</dados_de_mercado>`;

  const markdown = hasGroq() ? await generateGroq(userPrompt) : await generateAnthropic(userPrompt);
  if (!markdown) throw new Error("Newsletter vazia.");

  // Fontes: as manchetes que a newsletter efetivamente linkou
  const sources = new Map<string, string>();
  for (const n of headlines) if (markdown.includes(n.link)) sources.set(n.link, `${n.publisher}: ${n.title}`);

  return {
    date,
    markdown,
    generatedAt: new Date().toISOString(),
    sources: [...sources].slice(0, 12).map(([url, title]) => ({ url, title })),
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
  const p = unstable_cache(() => generate(date), ["monixing-newsletter", date], {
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
