import { NextResponse } from "next/server";
import { getLiveQuotes } from "@/lib/market";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Cotações ao vivo (mesma fonte e cache da barra superior) para os ativos visíveis numa lista.
 * Até 40 códigos da B3 por chamada. Ativo sem cotação simplesmente não vem: nunca devolve preço zero.
 */
export async function GET(req: Request) {
  if (!rateLimit(`cot:${clientIp(req)}`, 30, 60_000).allowed) return NextResponse.json({ error: "Muitas consultas; tente em 1 minuto." }, { status: 429 });
  const s = new URL(req.url).searchParams.get("s") ?? "";
  const symbols = [...new Set(s.toUpperCase().split(",").map((x) => x.trim()).filter((x) => /^[A-Z]{4}\d{1,2}$/.test(x)))].slice(0, 40);
  if (!symbols.length) return NextResponse.json({ quotes: {} });
  const live = await getLiveQuotes(symbols, 15).catch(() => ({}));
  const quotes = Object.fromEntries(Object.values(live).filter((q) => q.price > 0).map((q) => [q.symbol, { price: q.price, changePercent: q.changePercent, time: q.time }]));
  return NextResponse.json({ quotes, source: "B3 via Yahoo Finance (atraso de 15 min)", fetchedAt: new Date().toISOString() }, { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } });
}
