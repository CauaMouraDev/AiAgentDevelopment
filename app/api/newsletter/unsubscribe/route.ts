import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { removeSubscriber } from "@/lib/subscribers";

export const runtime = "nodejs";

const Body = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

export async function POST(req: Request) {
  if (!rateLimit(`unsubscribe:${clientIp(req)}`, 10, 60 * 60 * 1000).allowed) {
    return Response.json({ error: "Muitas tentativas. Tente mais tarde." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Informe um e-mail válido." }, { status: 400 });
  try {
    await removeSubscriber(parsed.data.email);
    // Mesma resposta exista ou não o e-mail, para não revelar quem é inscrito
    return Response.json({ ok: true });
  } catch (err) {
    console.error("Unsubscribe failed", err);
    return Response.json({ error: "Não foi possível cancelar agora. Escreva para o nosso contato e removemos manualmente." }, { status: 503 });
  }
}
