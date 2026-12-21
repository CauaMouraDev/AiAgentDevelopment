import Anthropic from "@anthropic-ai/sdk";
import { SITE_CONTEXT, SITE_CONTEXT_COMPACT, SYSTEM_PROMPT } from "./system-prompt";
import { CLIENT_TOOLS, TOOL_LABELS, isToolName, runTool } from "./tools";
import { GroqError, groqStream, hasGroq, type GroqMessage, type GroqTool } from "./groq";
import { checkAnswer } from "./verify";

export const MODEL = "claude-opus-5-5";
const MAX_ITERATIONS = 8;

export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "tool"; name: string; label: string }
  | { type: "check"; checked: number; unverified: string[] }
  | { type: "done" }
  | { type: "error"; message: string };

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic();
  return client;
}

function todayBR() {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "full", timeZone: "America/Sao_Paulo" }).format(new Date());
}

/**
 * Executa o FinAgent AI para uma conversa e emite eventos (texto em streaming e uso de ferramentas).
 * O loop de ferramentas roda no servidor; a chave da API nunca chega ao navegador.
 */
export async function runAgent(
  history: Anthropic.Beta.BetaMessageParam[],
  emit: (event: AgentEvent) => void,
  signal?: AbortSignal,
) {
  // Conferência: guarda o texto da resposta e os números das ferramentas; antes do "done", confere um contra o outro.
  let answer = "";
  const sources: string[] = [];
  const tap = (event: AgentEvent) => {
    if (event.type === "text") answer += event.text;
    if (event.type === "done") {
      const userText = history.filter((m) => m.role === "user").map((m) => (typeof m.content === "string" ? m.content : "")).join("\n");
      emit({ type: "check", ...checkAnswer(answer, sources, userText) });
    }
    emit(event);
  };
  if (hasGroq()) return runAgentGroq(history, tap, sources, signal);
  return runAgentClaude(history, tap, sources, signal);
}

async function runAgentClaude(
  history: Anthropic.Beta.BetaMessageParam[],
  emit: (event: AgentEvent) => void,
  sources: string[],
  signal?: AbortSignal,
) {
  const messages: Anthropic.Beta.BetaMessageParam[] = [...history];
  let jsonRetries = 0;

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    const stream = getClient().beta.messages.stream(
      {
        model: MODEL,
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        cache_control: { type: "ephemeral" },
        system: [
          { type: "text", text: SYSTEM_PROMPT },
          { type: "text", text: SITE_CONTEXT },
          { type: "text", text: `Data de hoje: ${todayBR()}.` },
        ],
        tools: [...CLIENT_TOOLS, { type: "web_search_20260209", name: "web_search", max_uses: 3 }],
        messages,
      },
      { signal },
    );

    stream.on("text", (delta) => emit({ type: "text", text: delta }));
    stream.on("streamEvent", (event) => {
      if (event.type === "content_block_start" && event.content_block.type === "server_tool_use") {
        emit({ type: "tool", name: "web_search", label: "Pesquisando na web" });
      }
    });

    let message: Anthropic.Beta.BetaMessage;
    try {
      message = await stream.finalMessage();
      jsonRetries = 0;
    } catch (err) {
      // Erros da API (auth, limite, etc.) sobem; JSON de ferramenta ilegível ou conexão caída são re-tentados.
      if (err instanceof Anthropic.APIError || signal?.aborted || jsonRetries++ >= 2) throw err;
      continue;
    }

    if (message.stop_reason === "refusal") {
      emit({
        type: "text",
        text: "\n\nNão consigo ajudar com esse pedido. Posso explicar conceitos de investimento, indicadores ou fazer simulações.",
      });
      break;
    }

    if (message.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: message.content });
      continue;
    }

    const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0) break;

    if (message.stop_reason === "max_tokens") {
      throw new Error("A resposta excedeu o limite de tamanho antes de concluir a chamada de ferramenta.");
    }

    messages.push({ role: "assistant", content: message.content });
    // Resultados de pesquisa na web e argumentos das ferramentas também são origem válida de números
    for (const b of message.content) if (b.type !== "text") sources.push(JSON.stringify(b));

    for (const t of toolUses) {
      emit({ type: "tool", name: t.name, label: isToolName(t.name) ? TOOL_LABELS[t.name] : t.name });
    }
    const results = await Promise.all(toolUses.map((t) => runTool(t.name, t.input)));
    results.forEach((r) => { if (!r.isError) sources.push(r.content); });
    messages.push({
      role: "user",
      content: toolUses.map(
        (t, idx): Anthropic.Beta.BetaToolResultBlockParam => ({
          type: "tool_result",
          tool_use_id: t.id,
          content: results[idx].content,
          is_error: results[idx].isError,
        }),
      ),
    });

    if (iteration === MAX_ITERATIONS - 1) {
      emit({ type: "text", text: "\n\n_(Limite de etapas atingido. Tente reformular a pergunta em partes menores.)_" });
    }
  }

  emit({ type: "done" });
}

/** Para o Groq vai só a primeira frase de cada descrição (economia de tokens). */
const GROQ_TOOLS: GroqTool[] = CLIENT_TOOLS.map((t) => ({
  type: "function",
  function: { name: t.name, description: (t.description ?? "").split(/(?<=\.)\s/)[0], parameters: t.input_schema },
}));

/** Corta resultados longos de ferramenta sem quebrar a leitura (avisa o corte). */
function clip(text: string) {
  return text.length <= GROQ_RESULT_CHARS ? text : `${text.slice(0, GROQ_RESULT_CHARS)}… [resultado cortado]`;
}

const GROQ_NOTE =
  "Neste ambiente a ferramenta web_search não está disponível: para fatos recentes use ultimas_noticias e, " +
  "se não encontrar, diga que não conseguiu confirmar. Chame as ferramentas pelo mecanismo de função, nunca escreva a chamada no texto. " +
  "OBRIGATÓRIO: qualquer valor de rendimento, IR, simulação, comparação, taxa ou cotação deve vir de uma ferramenta; " +
  "nunca calcule de cabeça, mesmo que peçam resposta curta. Copie os números e a alíquota exatamente como a ferramenta devolveu. " +
  "Não mostre ao usuário os nomes internos das ferramentas (ex.: calcular_juros_compostos); descreva o que faz em linguagem simples. " +
  "Escreva contas em texto simples (ex.: 5.000 × 1,1256² = R$ 6.334,65), nunca em LaTeX nem entre \\[ \\]. " +
  "1 ano = 365 dias = 17,5% de IR. " +
  "Para comparar aplicações de renda fixa (CDB, LCI, LCA, Tesouro) use comparar_renda_fixa; calcular_juros_compostos é para projeções com aportes. " +
  "A taxa mensal equivalente é (1 + taxa anual)^(1/12) − 1; nunca divida a taxa anual por 12. " +
  "Percentual do CDI incide sobre a taxa DI diária: explique com o campo como_calculamos da ferramenta, nunca como CDI × percentual. " +
  "Na linha de fonte cite o Banco Central, o Tesouro, a B3 ou a CoinGecko e 'simulação da Monixing', sem nome de ferramenta. " +
  "Ao comparar, diga qual opção rende mais líquido e por quanto, sem contradizer a tabela; a diferença vem pronta nos campos diferenca_*. " +
  "Para a poupança use comparar_renda_fixa com tipo poupanca (taxa oficial com TR), nunca 6% fixo.";

/** Limites para caber na cota de tokens por minuto do Groq. */
const GROQ_HISTORY_MSGS = 10;
const GROQ_HISTORY_CHARS = 9000;
const GROQ_RESULT_CHARS = 5000;
const GROQ_MAX_WAIT_S = 30;
const GROQ_MAX_WAITS = 5;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(id), reject(new Error("aborted"))), { once: true });
  });

/** Últimas mensagens da conversa, dentro do limite de caracteres (a mais recente sempre entra). */
function recentHistory(history: Anthropic.Beta.BetaMessageParam[]): GroqMessage[] {
  const out: GroqMessage[] = [];
  let chars = 0;
  for (const m of history.slice(-GROQ_HISTORY_MSGS).reverse()) {
    let text = typeof m.content === "string" ? m.content : "";
    if (out.length && chars + text.length > GROQ_HISTORY_CHARS) break;
    if (!out.length && text.length > GROQ_HISTORY_CHARS) text = text.slice(0, GROQ_HISTORY_CHARS);
    chars += text.length;
    out.unshift(m.role === "user" ? { role: "user", content: text } : { role: "assistant", content: text });
  }
  // A conversa enviada ao modelo precisa começar com o usuário.
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

/** Perguntas com números ou sobre mercado exigem ao menos uma ferramenta antes da resposta. */
const NEEDS_TOOL =
  /selic|cdi|ipca|infla|poupan|rend[ea]|render|rentab|juros|simul|aplica|cota[çc]|pre[çc]o d|d[óo]lar|bitcoin|cripto|a[çc][õo]es|\ba[çc][ãa]o\b|\bfiis?\b|tesouro|\bcdb|\blci|\blca|ibov|not[íi]cia|\b[A-Z]{4}\d{1,2}\b/i;

/** Mesmo loop de ferramentas do FinAgent, usando o Groq. */
async function runAgentGroq(
  history: Anthropic.Beta.BetaMessageParam[],
  emit: (event: AgentEvent) => void,
  sources: string[],
  signal?: AbortSignal,
) {
  const messages: GroqMessage[] = [
    { role: "system", content: `${SYSTEM_PROMPT}\n\n${SITE_CONTEXT_COMPACT}\n\nData de hoje: ${todayBR()}.\n\n${GROQ_NOTE}` },
    ...recentHistory(history),
  ];
  let waits = 0;

  const lastUser = history.at(-1);
  const forceTool = typeof lastUser?.content === "string" && NEEDS_TOOL.test(lastUser.content);

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    let out: Awaited<ReturnType<typeof groqStream>>;
    try {
      out = await groqStream(
        {
          messages,
          tools: GROQ_TOOLS,
          tool_choice: iteration === 0 && forceTool ? "required" : "auto",
          max_tokens: 4000,
          temperature: 0.2,
        },
        (delta) => emit({ type: "text", text: delta }),
        signal,
      );
    } catch (err) {
      // Cota por minuto esgotada: espera o tempo indicado pelo Groq e tenta de novo (até GROQ_MAX_WAITS vezes).
      const wait = err instanceof GroqError ? err.retryAfter : null;
      if (wait === null || wait > GROQ_MAX_WAIT_S || waits >= GROQ_MAX_WAITS || signal?.aborted) throw err;
      waits++;
      emit({ type: "tool", name: "fila", label: `Muita procura agora, aguardando ${Math.ceil(wait)} s para continuar` });
      await sleep((wait + 0.5) * 1000, signal);
      iteration--;
      continue;
    }

    if (out.toolCalls.length === 0) {
      if (out.finishReason === "length") emit({ type: "text", text: "\n\n_(Resposta cortada pelo limite de tamanho.)_" });
      break;
    }

    messages.push({ role: "assistant", content: out.text || null, tool_calls: out.toolCalls });
    for (const t of out.toolCalls) {
      const name = t.function.name;
      emit({ type: "tool", name, label: isToolName(name) ? TOOL_LABELS[name] : name });
    }
    const results = await Promise.all(
      out.toolCalls.map((t) => {
        let input: unknown = {};
        try {
          input = t.function.arguments ? JSON.parse(t.function.arguments) : {};
        } catch {
          return Promise.resolve({ content: "Argumentos da ferramenta em JSON inválido.", isError: true });
        }
        return runTool(t.function.name, input);
      }),
    );
    out.toolCalls.forEach((t, i) => {
      sources.push(t.function.arguments || "{}");
      if (!results[i].isError) sources.push(results[i].content);
    });
    out.toolCalls.forEach((t, i) =>
      messages.push({
        role: "tool",
        tool_call_id: t.id,
        content: (results[i].isError ? "ERRO: " : "") + clip(results[i].content),
      }),
    );

    if (iteration === MAX_ITERATIONS - 1) {
      emit({ type: "text", text: "\n\n_(Limite de etapas atingido. Tente reformular a pergunta em partes menores.)_" });
    }
  }

  emit({ type: "done" });
}
