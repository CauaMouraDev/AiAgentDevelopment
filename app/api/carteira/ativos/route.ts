import { NextResponse } from "next/server";
import { getFundamentals } from "@/lib/fundamentals";
import { getListedAssets } from "@/lib/market";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

/**
 * Cotações e indicadores dos ativos de bolsa de uma carteira.
 * Recebe só os códigos de negociação (nada de valores ou dados pessoais): ?t=PETR4,HGLG11
 */
export async function GET(req: Request) {
  const rl = rateLimit(`carteira:${clientIp(req)}`, 20, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Muitas consultas seguidas. Tente de novo em instantes." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } });
  const raw = new URL(req.url).searchParams.get("t") ?? "";
  const tickers = [...new Set(raw.toUpperCase().split(",").map((s) => s.trim()).filter((s) => /^[A-Z]{4}\d{1,2}B?$/.test(s)))].slice(0, 80);
  if (!tickers.length) return NextResponse.json({ error: "Informe ao menos um código, como PETR4." }, { status: 400 });

  const [f, list] = await Promise.all([getFundamentals(tickers), getListedAssets().catch(() => null)]);
  const quotes: Record<string, { price: number | null; kind: "acao" | "fii" | "etf" | "bdr" | null; name?: string | null; source: string }> = {};
  for (const t of tickers) {
    const s = f.stocks[t], fi = f.fiis[t];
    const l = list?.ok ? list.data.find((a) => a.symbol === t) : undefined;
    if (fi) quotes[t] = { price: fi.price ?? l?.price ?? null, kind: "fii", name: l?.name ?? null, source: "Fundamentus" };
    else if (s) quotes[t] = { price: s.price ?? l?.price ?? null, kind: "acao", name: s.name ?? l?.name ?? null, source: "Fundamentus" };
    else if (l) quotes[t] = { price: l.price, kind: /3[2-5]$|39$/.test(t) ? "bdr" : /11$/.test(t) ? "etf" : "acao", name: l.name, source: "brapi" };
  }
  return NextResponse.json(
    { ...f, quotes, sources: [...f.sources, { id: "brapi", label: "brapi · cotações de ETFs e BDRs", url: "https://brapi.dev", ok: !!list?.ok }] },
    { headers: { "Cache-Control": "private, max-age=300" } },
  );
}
