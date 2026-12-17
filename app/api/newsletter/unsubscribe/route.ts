import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { removeSubscriber } from "@/lib/subscribers";
import { supabaseServer } from "@/lib/supabase/server";
import { verifyUnsubscribe } from "@/lib/unsubscribe";

export const runtime = "nodejs";

/**
 * Cancelamento da newsletter. Só aceita:
 * - token assinado (link do e-mail, cancelamento em um clique RFC 8058 com ?t=, ou o token
 *   guardado no aparelho onde a pessoa se inscreveu);
 * - { self: true } com sessão ativa: cancela o e-mail da própria conta.
 * Um e-mail digitado sozinho não cancela nada, para ninguém remover a inscrição de outra pessoa.
 */
const Body = z.union([
  z.object({ token: z.string().min(10).max(600) }),
  z.object({ self: z.literal(true) }),
]);

const NO_LINK =
  "Use o link de cancelamento que vem em cada e-mail, entre na sua conta com o e-mail inscrito ou fale com o nosso contato.";

export async function POST(req: Request) {
  if (!rateLimit(`unsubscribe:${clientIp(req)}`, 10, 60 * 60 * 1000).allowed) {
    return Response.json({ error: "Muitas tentativas. Tente mais tarde." }, { status: 429 });
  }

  let email: string | null = null;
  const urlToken = new URL(req.url).searchParams.get("t");
  if (urlToken) {
    // Cancelamento em um clique enviado pelo cliente de e-mail (corpo: List-Unsubscribe=One-Click)
    email = verifyUnsubscribe(urlToken);
  } else {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: NO_LINK }, { status: 400 });
    if ("token" in parsed.data) {
      email = verifyUnsubscribe(parsed.data.token);
    } else {
      const sb = await supabaseServer();
      const { data } = sb ? await sb.auth.getUser() : { data: { user: null } };
      email = data.user?.email?.toLowerCase() ?? null;
      if (!email) return Response.json({ error: "Entre na sua conta para cancelar por aqui." }, { status: 401 });
    }
  }
  if (!email) return Response.json({ error: `Link inválido ou incompleto. ${NO_LINK}` }, { status: 400 });

  try {
    await removeSubscriber(email);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("Unsubscribe failed", err);
    return Response.json({ error: "Não foi possível cancelar agora. Escreva para o nosso contato e removemos manualmente." }, { status: 503 });
  }
}
