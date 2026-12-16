import { NextResponse } from "next/server";
import { getDossier } from "@/lib/asset-dossier";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

/** Ficha contábil de um ativo da B3 (?t=PETR4): indicadores, balanço, resultados, proventos e documentos. */
export async function GET(req: Request) {
  const rl = rateLimit(`ficha:${clientIp(req)}`, 20, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Muitas consultas seguidas. Tente de novo em instantes." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } });
  const t = (new URL(req.url).searchParams.get("t") ?? "").toUpperCase().trim();
  if (!/^[A-Z]{4}\d{1,2}B?$/.test(t)) return NextResponse.json({ error: "Código inválido. Use o formato PETR4 ou HGLG11." }, { status: 400 });
  try {
    const d = await getDossier(t);
    return NextResponse.json(d, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=21600" } });
  } catch {
    return NextResponse.json({ error: `Não encontramos dados públicos de ${t} nas fontes consultadas.` }, { status: 404 });
  }
}
