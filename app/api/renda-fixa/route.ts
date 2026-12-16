import { NextResponse } from "next/server";
import { getDebentures } from "@/lib/anbima";

/** Resumo das fontes de renda fixa de crédito privado (diagnóstico público, sem dados pessoais). */
export async function GET() {
  const d = await getDebentures();
  const code = d?.rows[0]?.code;
  const link = code ? await fetch(`https://data.anbima.com.br/debentures/${code}/caracteristicas`, { signal: AbortSignal.timeout(8000), cache: "no-store" }).then((r) => r.status, (e) => String(e)) : null;
  return NextResponse.json({
    debentures: d ? { refDate: d.refDate, legend: d.legend, head: d.head, count: d.rows.length, restored: !!d.restored, linkCheck: link, sample: d.rows.slice(0, 5), kinds: d.rows.reduce<Record<string, number>>((a, r) => ((a[r.kind] = (a[r.kind] ?? 0) + 1), a), {}) } : null,
  }, { headers: { "Cache-Control": "public, s-maxage=600" } });
}
