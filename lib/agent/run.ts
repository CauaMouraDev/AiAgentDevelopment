import Anthropic from "@anthropic-ai/sdk";
import { SITE_CONTEXT, SITE_CONTEXT_COMPACT, SYSTEM_PROMPT } from "./system-prompt";
import { CLIENT_TOOLS, TOOL_LABELS, isToolName, runTool } from "./tools";
import { GroqError, groqStream, hasGroq, type GroqMessage, type GroqTool } from "./groq";
import { checkAnswer } from "./verify";
import { parseRFQuestion } from "./intent-rf";
import { explainRF } from "./explain-rf";
import { ir5Rate } from "@/lib/ir-isentos";

export const MODEL = "claude-opus-5-5";
const MAX_ITERATIONS = 8;

export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "tool"; name: string; label: string }
  | { type: "check"; checked: number; unverified: string[] }
  /** Resultado estruturado de simular_renda_fixa: o chat desenha a tabela direto daqui, sem passar pelo texto do modelo. */
  | { type: "calc"; data: RFCalc; product: string | null; fallback: string }
  | { type: "done" }
  | { type: "error"; message: string };

export type RFCalc = Record<string, unknown> & { ok: true; cenario: string };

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
  opts: { llm?: boolean } = {},
) {
  // Conferência: guarda o texto da resposta e os números das ferramentas; antes do "done", confere um contra o outro.
  let answer = "";
  const sources: string[] = [];
  let calcFallback: string | null = null;
  const tap = (event: AgentEvent) => {
    if (event.type === "text") answer += event.text;
    if (event.type === "calc") calcFallback = event.fallback;
    if (event.type === "done") {
      const userText = history.filter((m) => m.role === "user").map((m) => (typeof m.content === "string" ? m.content : "")).join("\n");
      emit({ type: "check", ...checkAnswer(answer, sources, userText) });
    }
    emit(event);
  };

  // Caminho determinístico: pergunta de renda fixa com valor, produto, taxa e prazo claros → o servidor calcula
  // pelo núcleo (lib/rf-core) antes do modelo; o modelo só explica, com os números já fixados.
  const last = history.at(-1);
  const lastText = last && last.role === "user" && typeof last.content === "string" ? last.content : "";
  const intent = lastText ? parseRFQuestion(lastText, { lciTax: ir5Rate() }) : null;
  let messages = history;
  if (intent) {
    const x = intent.indexer;
    const args = {
      valor: intent.principal,
      prazo_quantidade: intent.term.unit === "datas" ? 0 : intent.term.n,
      prazo_unidade: intent.term.unit === "datas" ? "dias" : intent.term.unit,
      indexador: x.type === "cdi_pct" ? "percentual_cdi" : x.type === "cdi_spread" ? "cdi_mais_spread" : "prefixado",
      taxa_percentual: Math.round((x.type === "cdi_pct" ? x.pct : x.type === "cdi_spread" ? x.spread : x.type === "prefixado" ? x.rate : 0) * 1e8) / 1e6,
      tributacao: intent.tax.regime === "regressivo" ? "regressivo" : intent.tax.regime === "isento" ? "isento" : "aliquota_fixa",
      ...(intent.tax.regime === "fixo" ? { aliquota_fixa_percentual: intent.tax.rate * 100 } : {}),
    };
    tap({ type: "tool", name: "simular_renda_fixa", label: TOOL_LABELS.simular_renda_fixa });
    const r = await runTool("simular_renda_fixa", args);
    if (!r.isError) {
      sources.push(r.content);
      const data = JSON.parse(r.content) as RFCalc;
      const fallback = explainRF(data as never, intent.product) + (intent.taxNote ? `\n- ${intent.taxNote}` : "");
      tap({ type: "calc", data, product: intent.product, fallback });
      messages = [
        ...history.slice(0, -1),
        {
          role: "user",
          content:
            `${lastText}\n\n[Resultado da ferramenta simular_renda_fixa, já calculado pelo servidor com o CDI oficial. ` +
            `A tabela com estes números já aparece para a pessoa. Explique em poucas linhas usando EXATAMENTE estes valores, ` +
            `cite a convenção de prazo e a alíquota de IR, e não recalcule nem chame simular_renda_fixa de novo: ${r.content}]` +
            (intent.taxNote ? ` [Tributação: ${intent.taxNote}]` : ""),
        },
      ];
    }
  }

  if (opts.llm === false) {
    // Sem chave de IA: só a resposta determinística, se houver; senão o erro explica a limitação.
    if (calcFallback) { tap({ type: "text", text: calcFallback }); tap({ type: "done" }); return; }
    throw new Error("no-llm");
  }
  try {
    if (hasGroq()) return await runAgentGroq(messages, tap, sources, signal);
    return await runAgentClaude(messages, tap, sources, signal);
  } catch (err) {
    // O modelo falhou (limite, timeout, stream caído), mas o cálculo já existe: entrega a explicação determinística.
    if (calcFallback && !signal?.aborted) {
      tap({ type: "text", text: (answer ? "\n\n" : "") + calcFallback });
      tap({ type: "done" });
      return;
    }
    throw err;
  }
}

/** Emite o quadro estruturado quando o próprio modelo chamou simular_renda_fixa. */
function emitCalc(name: string, content: string, isError: boolean, emit: (e: AgentEvent) => void) {
  if (name !== "simular_renda_fixa" || isError) return;
  try {
    const data = JSON.parse(content) as RFCalc;
    if (data.ok) emit({ type: "calc", data, product: null, fallback: explainRF(data as never) });
  } catch { /* conteúdo não-JSON: ignora */ }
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
    results.forEach((r, k) => { if (!r.isError) sources.push(r.content); emitCalc(toolUses[k].name, r.content, r.isError, emit); });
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
  "Responda sempre em português do Brasil. " +
  "Escreva contas em texto simples (ex.: 5.000 × 1,1256² = R$ 6.334,65), nunca em LaTeX nem entre \\[ \\]. " +
  "1 ano = 365 dias = 17,5% de IR. " +
  "Para quanto rende UMA aplicação (X% do CDI, CDI + spread, prefixado) use simular_renda_fixa; para comparar aplicações use comparar_renda_fixa; calcular_juros_compostos é para projeções com aportes. Nunca passe 13,65 × 1,10 como taxa anual. " +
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

/** Pergunta de conceito, sem número: a resposta pode sair sem ferramenta ("o que é inflação implícita?"). */
const CONCEPT = /^\s*(o que (é|e|são|sao|significa)|(me )?expli(que|ca)|como funciona|qual (é |e )?a diferen[çc]a|por ?qu[eê]|defin)/i;
const NOW = /hoje|agora|atual|esta semana|este m[êe]s|\b[A-Z]{4}\d{1,2}\b/;
export const mustUseTool = (q: string) => NEEDS_TOOL.test(q) && !(CONCEPT.test(q) && !/\d/.test(q) && !NOW.test(q));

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
  let forceTool = typeof lastUser?.content === "string" && mustUseTool(lastUser.content);

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    let out: Awaited<ReturnType<typeof groqStream>>;
    // Com ferramenta obrigatória o texto fica retido até o fim: se o modelo não chamar nenhuma, o Groq encerra o
    // stream com erro e a tentativa é descartada sem a pessoa ver uma resposta pela metade.
    const forced = iteration === 0 && forceTool;
    let held = "";
    try {
      out = await groqStream(
        {
          messages,
          tools: GROQ_TOOLS,
          tool_choice: forced ? "required" : "auto",
          max_tokens: 4000,
          temperature: 0.2,
        },
        (delta) => { if (forced) held += delta; else emit({ type: "text", text: delta }); },
        signal,
      );
      if (held) emit({ type: "text", text: held });
    } catch (err) {
      // Modelo não chamou a ferramenta obrigatória: tenta de novo, uma vez, deixando a escolha com ele.
      if (forced && err instanceof GroqError && (err.status === 500 || err.status === 400) && !signal?.aborted) {
        forceTool = false;
        iteration--;
        continue;
      }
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
      emitCalc(t.function.name, results[i].content, results[i].isError, emit);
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
