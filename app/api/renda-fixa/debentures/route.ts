import { NextResponse } from "next/server";
import { getDebentures } from "@/lib/anbima";
import { debentureRowsOf } from "@/lib/fixed-income-catalog";
import { getMacroIndicators } from "@/lib/market";

/** Debêntures do mercado secundário com rentabilidade estimada (taxa indicativa ANBIMA + CDI/IPCA do BCB). */
export async function GET() {
  const [set, macro] = await Promise.all([getDebentures(), getMacroIndicators()]);
  if (!set) return NextResponse.json({ ok: false, error: "ANBIMA indisponível no momento" }, { status: 503 });
  const cdi = macro.cdi.ok ? macro.cdi.data.value : null;
  const ipca = macro.ipca12m.ok ? macro.ipca12m.data.value : null;
  return NextResponse.json(
    { ok: true, refDate: set.refDate, restored: !!set.restored, rows: debentureRowsOf(set, cdi, ipca) },
    { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=21600" } },
  );
}
