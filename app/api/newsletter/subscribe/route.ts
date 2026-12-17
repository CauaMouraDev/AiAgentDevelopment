import { z } from "zod";
import { LEGAL } from "@/content/site";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { addSubscriber } from "@/lib/subscribers";
import { signUnsubscribe } from "@/lib/unsubscribe";

export const runtime = "nodejs";

const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  // Consentimento livre, informado e inequívoco (LGPD art. 8º): a caixa não vem marcada e é obrigatória
  consent: z.literal(true),
});

export async function POST(req: Request) {
  if (!rateLimit(`subscribe:${clientIp(req)}`, 5, 60 * 60 * 1000).allowed) {
    return Response.json({ error: "Muitas tentativas. Tente mais tarde." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Informe um e-mail válido e marque a caixa de consentimento." }, { status: 400 });
  }
  try {
    await addSubscriber(parsed.data.email, LEGAL.atualizadoEm);
    // Token de cancelamento guardado só neste aparelho, para a opção "desfazer"
    return Response.json({ ok: true, token: signUnsubscribe(parsed.data.email) });
  } catch (err) {
    console.error("Subscribe failed", err);
    return Response.json({ error: "Não foi possível concluir a inscrição agora. Tente novamente mais tarde." }, { status: 503 });
  }
}
