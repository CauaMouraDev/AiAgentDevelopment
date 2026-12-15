import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { runAgent, type AgentEvent } from "@/lib/agent/run";
import { GroqError, hasGroq } from "@/lib/agent/groq";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8000) }))
    .min(1)
    .max(40),
});

export async function POST(req: Request) {
  if (!hasGroq() && !process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "O FinAgent AI ainda não foi configurado (chave de IA ausente)." }, { status: 503 });
  }
  const limit = rateLimit(`chat:${clientIp(req)}`, 20, 10 * 60 * 1000);
  if (!limit.allowed) {
    return Response.json(
      { error: "Muitas perguntas em pouco tempo. Tente novamente em alguns minutos." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Requisição inválida." }, { status: 400 });

  const history = parsed.data.messages;
  if (history[0].role !== "user" || history.at(-1)!.role !== "user") {
    return Response.json({ error: "A conversa deve começar e terminar com uma mensagem do usuário." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (event: AgentEvent) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      try {
        await runAgent(history, send, req.signal);
      } catch (err) {
        console.error("FinAgent error", err);
        let message = "O FinAgent está indisponível no momento. Tente novamente em instantes.";
        if (err instanceof GroqError && (err.status === 401 || err.status === 403)) message = "O FinAgent não está configurado (chave da API ausente ou inválida).";
        else if (err instanceof GroqError && err.status === 429) message = "O FinAgent está com muita demanda agora. Tente em instantes.";
        else if (err instanceof Anthropic.AuthenticationError) message = "O FinAgent não está configurado (chave da API ausente ou inválida).";
        else if (err instanceof Anthropic.RateLimitError) message = "O FinAgent está com muita demanda agora. Tente em instantes.";
        if (!req.signal.aborted) send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(body, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform" },
  });
}
