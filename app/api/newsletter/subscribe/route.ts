import { promises as fs } from "fs";
import path from "path";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Body = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

/**
 * Inscrição na newsletter.
 * Armazena em data/subscribers.json, o que funciona em servidor próprio/desenvolvimento.
 * Em hospedagem serverless (sistema de arquivos somente leitura), troque por um banco de dados
 * ou pela lista de contatos do seu provedor de e-mail (Resend, Mailchimp, Brevo...).
 */
export async function POST(req: Request) {
  if (!rateLimit(`subscribe:${clientIp(req)}`, 5, 60 * 60 * 1000).allowed) {
    return Response.json({ error: "Muitas tentativas. Tente mais tarde." }, { status: 429 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Informe um e-mail válido." }, { status: 400 });

  const file = path.join(process.cwd(), "data", "subscribers.json");
  try {
    const list: Array<{ email: string; createdAt: string }> = JSON.parse(await fs.readFile(file, "utf8").catch(() => "[]"));
    if (!list.some((s) => s.email === parsed.data.email)) {
      list.push({ email: parsed.data.email, createdAt: new Date().toISOString() });
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify(list, null, 2));
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error("Subscribe failed", err);
    return Response.json({ error: "Não foi possível concluir a inscrição agora." }, { status: 500 });
  }
}
