/**
 * Cliente do Groq (API compatível com OpenAI), usado pelo FinAgent AI e pela newsletter
 * quando GROQ_API_KEY está configurada. Sem SDK: só fetch, no servidor.
 */

const BASE = process.env.GROQ_BASE_URL ?? "https://api.groq.com/openai/v1";

/** Ordem de preferência; GROQ_MODEL (opcional) tem prioridade. */
const PREFERRED = [
  "openai/gpt-oss-120b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "moonshotai/kimi-k2-instruct-0905",
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-20b",
  "meta-llama/llama-4-maverick-17b-128e-instruct",
];

export class GroqError extends Error {
  /** Segundos sugeridos pelo Groq até liberar a cota (só em 429). */
  retryAfter: number | null;
  constructor(public status: number, message: string) {
    super(message);
    this.retryAfter = status === 429 ? parseWait(message) : null;
  }
}

/** Lê "try again in 5.9s" ou "in 1m2.5s" da mensagem de limite do Groq. */
function parseWait(msg: string): number | null {
  const m = /try again in (?:(\d+)m)?([\d.]+)s/i.exec(msg);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : null;
}

export function hasGroq() {
  return Boolean(process.env.GROQ_API_KEY);
}

function headers() {
  return { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" };
}

async function fail(res: Response): Promise<never> {
  const text = await res.text().catch(() => "");
  let msg = text.slice(0, 300);
  try {
    msg = JSON.parse(text)?.error?.message ?? msg;
  } catch {}
  throw new GroqError(res.status, `Groq ${res.status}: ${msg}`);
}

let modelCache: { ids: string[]; at: number } | null = null;

/**
 * Modelos candidatos, em ordem: GROQ_MODEL (se houver) e depois os da lista de preferência
 * disponíveis na conta. Cada modelo tem sua própria cota por minuto no Groq, então quando um
 * bate no limite a chamada segue para o próximo.
 */
export async function groqModels(): Promise<string[]> {
  const forced = process.env.GROQ_MODEL ? [process.env.GROQ_MODEL] : [];
  if (modelCache && Date.now() - modelCache.at < 6 * 60 * 60 * 1000) return [...new Set([...forced, ...modelCache.ids])];
  let ids = PREFERRED.slice(0, 3);
  try {
    const res = await fetch(`${BASE}/models`, { headers: headers(), cache: "no-store" });
    if (res.status === 401 || res.status === 403) await fail(res);
    if (res.ok) {
      const data = (await res.json()) as { data?: Array<{ id: string; active?: boolean }> };
      const available = new Set((data.data ?? []).filter((m) => m.active !== false).map((m) => m.id));
      const found = PREFERRED.filter((m) => available.has(m));
      if (found.length) ids = found;
    }
  } catch (err) {
    if (err instanceof GroqError) throw err;
  }
  modelCache = { ids, at: Date.now() };
  return [...new Set([...forced, ...ids])];
}

/** POST em chat/completions tentando os modelos em ordem; pula os que estão no limite ou indisponíveis. */
async function post(body: Record<string, unknown>, signal?: AbortSignal) {
  const models = await groqModels();
  let last: GroqError | null = null;
  let wait: number | null = null;
  for (const model of models) {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ ...body, model }),
      signal,
      cache: "no-store",
    });
    if (res.ok && res.body) return res;
    try {
      await fail(res);
    } catch (err) {
      last = err as GroqError;
      if (last.retryAfter !== null) wait = Math.min(wait ?? Infinity, last.retryAfter);
      const retryable = last.status === 429 || last.status === 413 || last.status === 404 || last.status >= 500 ||
        (last.status === 400 && /decommission|not found|does not exist|not support/i.test(last.message));
      if (!retryable) throw last;
    }
  }
  if (last && wait !== null) last.retryAfter = wait; // menor espera entre os modelos tentados
  throw last ?? new GroqError(503, "Groq indisponível.");
}

export type GroqToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type GroqMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: GroqToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type GroqTool = { type: "function"; function: { name: string; description: string; parameters: unknown } };

type Body = {
  messages: GroqMessage[];
  tools?: GroqTool[];
  max_tokens?: number;
  temperature?: number;
  tool_choice?: "auto" | "required" | "none";
};

/** Chamada sem streaming (newsletter). */
export async function groqComplete(body: Body, signal?: AbortSignal) {
  const res = await post({ ...body }, signal);
  const data = (await res.json()) as {
    choices: Array<{ message: { content: string | null }; finish_reason: string }>;
  };
  const c = data.choices[0];
  return { text: c?.message?.content ?? "", finishReason: c?.finish_reason ?? "" };
}

/**
 * Chamada com streaming. Emite o texto conforme chega e devolve a mensagem completa
 * (texto + chamadas de ferramenta montadas a partir dos deltas).
 */
export async function groqStream(body: Body, onText: (delta: string) => void, signal?: AbortSignal) {
  const res = await post({ stream: true, ...body }, signal);

  let text = "";
  let finishReason = "";
  const calls: GroqToolCall[] = [];
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") continue;
      let chunk: {
        choices?: Array<{
          delta?: {
            content?: string | null;
            tool_calls?: Array<{ index: number; id?: string; function?: { name?: string; arguments?: string } }>;
          };
          finish_reason?: string | null;
        }>;
        error?: { message?: string };
      };
      try {
        chunk = JSON.parse(payload);
      } catch {
        continue;
      }
      if (chunk.error) throw new GroqError(500, `Groq: ${chunk.error.message ?? "erro no streaming"}`);
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const d = choice.delta;
      if (d?.content) {
        text += d.content;
        onText(d.content);
      }
      for (const tc of d?.tool_calls ?? []) {
        const cur = (calls[tc.index] ??= { id: "", type: "function", function: { name: "", arguments: "" } });
        if (tc.id) cur.id = tc.id;
        if (tc.function?.name) cur.function.name += tc.function.name;
        if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
      }
      if (choice.finish_reason) finishReason = choice.finish_reason;
    }
  }

  return { text, finishReason, toolCalls: calls.filter(Boolean).map((c, i) => ({ ...c, id: c.id || `call_${i}` })) };
}
