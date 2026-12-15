/**
 * Cliente do Groq (API compatível com OpenAI), usado pelo FinAgent AI e pela newsletter
 * quando GROQ_API_KEY está configurada. Sem SDK: só fetch, no servidor.
 */

const BASE = process.env.GROQ_BASE_URL ?? "https://api.groq.com/openai/v1";

/** Ordem de preferência; GROQ_MODEL (opcional) tem prioridade. */
const PREFERRED = [
  "openai/gpt-oss-120b",
  "moonshotai/kimi-k2-instruct-0905",
  "moonshotai/kimi-k2-instruct",
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-20b",
];

export class GroqError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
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

let modelCache: { id: string; at: number } | null = null;

/** Escolhe o modelo: GROQ_MODEL, ou o primeiro da lista de preferência disponível na conta. */
export async function groqModel(): Promise<string> {
  if (process.env.GROQ_MODEL) return process.env.GROQ_MODEL;
  if (modelCache && Date.now() - modelCache.at < 6 * 60 * 60 * 1000) return modelCache.id;
  let id = PREFERRED[0];
  try {
    const res = await fetch(`${BASE}/models`, { headers: headers(), cache: "no-store" });
    if (res.status === 401 || res.status === 403) await fail(res);
    if (res.ok) {
      const data = (await res.json()) as { data?: Array<{ id: string; active?: boolean }> };
      const available = new Set((data.data ?? []).filter((m) => m.active !== false).map((m) => m.id));
      id = PREFERRED.find((m) => available.has(m)) ?? id;
    }
  } catch (err) {
    if (err instanceof GroqError) throw err;
  }
  modelCache = { id, at: Date.now() };
  return id;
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
};

/** Chamada sem streaming (newsletter). */
export async function groqComplete(body: Body, signal?: AbortSignal) {
  const model = await groqModel();
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ model, ...body }),
    signal,
    cache: "no-store",
  });
  if (!res.ok) await fail(res);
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
  const model = await groqModel();
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ model, stream: true, ...body }),
    signal,
    cache: "no-store",
  });
  if (!res.ok || !res.body) await fail(res);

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
