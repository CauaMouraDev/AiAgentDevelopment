import { getDailyNewsletter } from "@/lib/newsletter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Gera (ou devolve do cache) a newsletter do dia.
 * Chamado pelo agendamento diário do vercel.json com Authorization: Bearer <CRON_SECRET>.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const n = await getDailyNewsletter();
    return Response.json({ ok: true, date: n.date, generatedAt: n.generatedAt });
  } catch (err) {
    console.error("Newsletter generation failed", err);
    return Response.json({ ok: false, error: "Falha ao gerar a newsletter." }, { status: 500 });
  }
}
