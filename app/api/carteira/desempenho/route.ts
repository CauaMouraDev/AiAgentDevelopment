import { NextResponse } from "next/server";
import { getCryptoQuotes, getDailyCloses, getDividends, getLiveQuotes, getMacroIndicators } from "@/lib/market";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 30;

export type PerfAsset = {
  price: number; time: string; source: string; delayed: boolean;
  day: number | null; m1: number | null; m3: number | null; m12: number | null; ytd: number | null;
  w52High: number | null; w52Low: number | null; vol: number | null; spark: number[];
  /** Proventos com data ex nos últimos 12 meses (R$ por ação/cota) e dividend yield sobre o preço atual; null sem histórico na fonte. */
  div12: number | null; dy12: number | null;
  /** Retorno total em 12 meses: variação do preço + proventos com data ex no período, sobre o preço de 12 meses atrás (sem reinvestir). */
  tr12: number | null;
};
export type PerfCrypto = { price: number; time: string | null; day: number | null; marketCap: number | null; source: string };
export type PerfResponse = {
  assets: Record<string, PerfAsset>;
  crypto: Record<string, PerfCrypto>;
  macro: { cdi: { v: number; ref: string } | null; ipca: { v: number; ref: string } | null };
  asOf: string;
};

const ret = (closes: Array<{ t: number; c: number }>, last: number, daysAgo: number) => {
  const cut = Date.now() - daysAgo * 86400e3;
  const base = [...closes].reverse().find((k) => k.t <= cut);
  return base ? (last / base.c - 1) * 100 : null;
};

/**
 * Desempenho dos ativos de uma carteira com fontes de mercado:
 * B3 (via Yahoo Finance, atraso de até 15 min) para bolsa, CoinGecko para cripto e Banco Central para CDI e IPCA.
 * Recebe só códigos: ?rv=PETR4,HGLG11&cr=bitcoin
 */
export async function GET(req: Request) {
  const rl = rateLimit(`desempenho:${clientIp(req)}`, 30, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Muitas consultas seguidas." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } });
  const sp = new URL(req.url).searchParams;
  const rv = [...new Set((sp.get("rv") ?? "").toUpperCase().split(",").map((s) => s.trim()).filter((s) => /^[A-Z]{4}\d{1,2}B?$/.test(s)))].slice(0, 40);
  const cr = [...new Set((sp.get("cr") ?? "").toLowerCase().split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9-]{2,64}$/.test(s)))].slice(0, 25);

  const [live, daily, crypto, macro, divs] = await Promise.all([
    rv.length ? getLiveQuotes(rv, 30).catch(() => ({} as Awaited<ReturnType<typeof getLiveQuotes>>)) : Promise.resolve({} as Awaited<ReturnType<typeof getLiveQuotes>>),
    Promise.all(rv.map((t) => getDailyCloses(t))),
    cr.length ? getCryptoQuotes(cr) : Promise.resolve(null),
    getMacroIndicators(),
    Promise.all(rv.map((t) => getDividends(t).catch(() => null))),
  ]);
  const cut = new Date(Date.now() - 365 * 86400e3).toISOString().slice(0, 10);

  const assets: Record<string, PerfAsset> = {};
  rv.forEach((t, i) => {
    const q = live[t], d = daily[i];
    const closes = d?.closes ?? [];
    const last = q?.price ?? closes.at(-1)?.c;
    if (!last) return;
    const yStart = new Date(new Date().getFullYear(), 0, 1).getTime();
    const yBase = closes.filter((k) => k.t < yStart).at(-1);
    let vol: number | null = null;
    const tail = closes.slice(-64);
    if (tail.length > 20) {
      const r = tail.slice(1).map((k, j) => Math.log(k.c / tail[j].c));
      const m = r.reduce((a, b) => a + b, 0) / r.length;
      vol = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(252) * 100;
    }
    const step = Math.max(1, Math.floor(closes.length / 60));
    const ev = divs[i]?.events;
    const div12 = ev && ev.length ? ev.filter((e) => e.exDate >= cut).reduce((a, e) => a + e.amount, 0) : null;
    assets[t] = {
      price: last,
      time: q?.time ?? new Date(closes.at(-1)!.t).toISOString(),
      source: q ? "B3 via Yahoo Finance" : "B3 via Yahoo Finance (fechamento)",
      delayed: true,
      day: q?.changePercent ?? null,
      m1: ret(closes, last, 30), m3: ret(closes, last, 91), m12: closes.length > 200 ? ret(closes, last, 365) : null,
      ytd: yBase ? (last / yBase.c - 1) * 100 : null,
      // Faixa de 52 semanas pelos fechamentos (série já sem picos isolados), incluindo o preço atual
      w52High: closes.length ? Math.max(last, ...closes.map((k) => k.c)) : q?.w52High ?? null,
      w52Low: closes.length ? Math.min(last, ...closes.map((k) => k.c)) : q?.w52Low ?? null,
      vol,
      spark: closes.filter((_, j) => j % step === 0).map((k) => k.c).concat(q ? [q.price] : []),
      div12, dy12: div12 != null ? (div12 / last) * 100 : null,
      tr12: (() => {
        if (closes.length <= 200 || !ev) return null;
        const t0 = Date.now() - 365 * 86400e3;
        const base = [...closes].reverse().find((k) => k.t <= t0);
        if (!base) return null;
        const from = new Date(base.t).toISOString().slice(0, 10);
        const paid = ev.filter((e) => e.exDate > from).reduce((a, e) => a + e.amount, 0);
        return ((last + paid) / base.c - 1) * 100;
      })(),
    };
  });

  const cryptoOut: Record<string, PerfCrypto> = {};
  if (crypto?.ok) for (const c of crypto.data.quotes) cryptoOut[c.id] = { price: c.priceBrl, time: c.lastUpdated, day: c.change24h, marketCap: c.marketCapBrl, source: "CoinGecko" };

  const body: PerfResponse = {
    assets,
    crypto: cryptoOut,
    macro: {
      cdi: macro.cdi.ok ? { v: macro.cdi.data.value, ref: macro.cdi.data.referenceDate } : null,
      ipca: macro.ipca12m.ok ? { v: macro.ipca12m.data.value, ref: macro.ipca12m.data.referenceDate } : null,
    },
    asOf: new Date().toISOString(),
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "private, max-age=30" } });
}
