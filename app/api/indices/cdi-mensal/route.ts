import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";

/**
 * CDI acumulado em cada mês (% a.m.), Banco Central, SGS série 4391. O mês corrente vem parcial e é marcado.
 * Usado como benchmark histórico no Raio-X de desempenho (mesmo período dos retornos informados).
 */
const load = unstable_cache(async () => {
  const end = new Date();
  const start = new Date(end.getTime() - 20 * 365 * 864e5);
  const f = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const res = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.4391/dados?formato=json&dataInicial=${f(start)}&dataFinal=${f(end)}`, { signal: AbortSignal.timeout(15000), cache: "no-store" });
  if (!res.ok) throw new Error(`BCB HTTP ${res.status}`);
  const rows = (await res.json()) as Array<{ data: string; valor: string }>;
  const months = rows
    .map((r) => ({ m: `${r.data.slice(6, 10)}-${r.data.slice(3, 5)}`, v: Number(r.valor) }))
    .filter((r) => /^\d{4}-\d{2}$/.test(r.m) && Number.isFinite(r.v) && r.v > -5 && r.v < 10);
  if (months.length < 12) throw new Error("Série do CDI mensal incompleta");
  return { months, fetchedAt: new Date().toISOString() };
}, ["cdi-mensal-4391"], { revalidate: 6 * 3600 });

export async function GET() {
  try {
    const d = await load();
    const nowM = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
    return NextResponse.json({ ok: true, source: "Banco Central do Brasil, SGS 4391 (CDI acumulado no mês)", partial: d.months.at(-1)?.m === nowM ? nowM : null, ...d },
      { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=21600" } });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "indisponível" }, { status: 503 });
  }
}
