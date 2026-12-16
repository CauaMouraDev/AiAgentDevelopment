import { NextResponse } from "next/server";
import { getFundamentals } from "@/lib/fundamentals";
import { getListedAssets, lookupAsset, type AssetClass } from "@/lib/market";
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
  type Kind = "acao" | "fii" | "etf" | "bdr";
  const quotes: Record<string, { price: number | null; kind: Kind | null; fundType?: "FII" | "Fiagro" | "FI-Infra" | null; name?: string | null; source: string }> = {};
  // Tipo oficial do ativo na B3 (brapi): o final do código não basta (final 11 pode ser FII, Fiagro, FI-Infra, ETF ou unit)
  const KIND: Record<AssetClass, Kind | null> = { "Ações": "acao", FIIs: "fii", Fiagro: "fii", "FI-Infra": "fii", ETFs: "etf", BDRs: "bdr", Cripto: null };
  const FUND: Partial<Record<AssetClass, "FII" | "Fiagro" | "FI-Infra">> = { FIIs: "FII", Fiagro: "Fiagro", "FI-Infra": "FI-Infra" };
  const listed = await Promise.all(tickers.map(async (t) => {
    const l = (list?.ok ? list.data.find((a) => a.symbol === t) : undefined) ?? (await lookupAsset(t)) ?? undefined;
    return [t, l] as const;
  }));
  for (const [t, l] of listed) {
    const s = f.stocks[t], fi = f.fiis[t];
    const official = l ? KIND[l.assetClass] : null;
    if (fi) quotes[t] = { price: fi.price ?? l?.price ?? null, kind: "fii", fundType: l ? FUND[l.assetClass] ?? "FII" : "FII", name: l?.name ?? null, source: "Fundamentus" };
    else if (s && (!official || official === "acao")) quotes[t] = { price: s.price ?? l?.price ?? null, kind: "acao", name: s.name ?? l?.name ?? null, source: "Fundamentus" };
    else if (l && official) quotes[t] = { price: s?.price ?? l.price, kind: official, fundType: FUND[l.assetClass] ?? null, name: l.name, source: "brapi" };
  }
  return NextResponse.json(
    { ...f, quotes, sources: [...f.sources, { id: "brapi", label: "brapi · cotações de ETFs e BDRs", url: "https://brapi.dev", ok: !!list?.ok }] },
    { headers: { "Cache-Control": "private, max-age=300" } },
  );
}
