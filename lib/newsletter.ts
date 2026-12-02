import Anthropic from "@anthropic-ai/sdk";
import { unstable_cache } from "next/cache";
import { RADAR } from "@/content/radar";
import { MODEL } from "@/lib/agent/run";
import { SYSTEM_PROMPT } from "@/lib/agent/system-prompt";
import { getCryptoQuotes, getMacroIndicators, getQuotes } from "@/lib/market";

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
## Juros e inflação (Selic, CDI, IPCA e o que isso significa para a renda fixa)
## Bolsa e FIIs (movimentos dos ativos do radar - variação de preço não é recomendação)
## Cripto
## Conceito do dia (um indicador financeiro explicado de forma simples, com exemplo numérico)
## Agenda e notícias (fatos relevantes pesquisados na web, com fonte)

Regras adicionais:
- Use APENAS os números do bloco DADOS DE MERCADO ou de fontes encontradas na pesquisa; cite a fonte e a data.
- Se um dado estiver indisponível, escreva "dado indisponível" - nunca estime.
- Não faça recomendação de compra ou venda nem projeções de preço.
- Termine com: "_Conteúdo educacional. Não constitui recomendação de investimento._"
- Responda apenas com a newsletter, sem comentários antes ou depois.
`.trim();

async function generate(date: string): Promise<Newsletter> {
  const [macro, stocks, fiis, crypto] = await Promise.all([
    getMacroIndicators(),
    getQuotes(RADAR.acoes.map((a) => a.ticker)),
    getQuotes(RADAR.fiis.map((a) => a.ticker)),
    getCryptoQuotes(RADAR.cripto.map((c) => c.id)),
  ]);
  const marketData = JSON.stringify({ macro, acoes: stocks, fiis, cripto: crypto }, null, 1);

  const client = new Anthropic();
  const convo: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content:
        `Escreva a newsletter de ${date}. Pesquise as principais notícias de economia e mercado do Brasil e do mundo de hoje.\n\n` +
        `<dados_de_mercado>\n${marketData}\n</dados_de_mercado>`,
    },
  ];

  let message: Anthropic.Beta.BetaMessage;
  // Turnos longos de pesquisa podem pausar (pause_turn); o turno é reenviado para continuar, até 3 vezes.
  for (let attempt = 0; ; attempt++) {
    message = await client.beta.messages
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
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 5 }],
        messages: convo,
      })
      .finalMessage();
    if (message.stop_reason !== "pause_turn" || attempt >= 3) break;
    convo.push({ role: "assistant", content: message.content });
  }

  if (message.stop_reason === "refusal") throw new Error("Geração da newsletter recusada pelo modelo.");

  const markdown = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  if (!markdown) throw new Error("Newsletter vazia.");

  // Fontes citadas pela pesquisa na web
  const sources = new Map<string, string>();
  for (const block of message.content) {
    if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
      for (const r of block.content) if (r.type === "web_search_result") sources.set(r.url, r.title);
    }
  }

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
