import { NextResponse } from "next/server";
import { getLiveSnapshot } from "@/lib/live-snapshot";

export const dynamic = "force-dynamic";

/** Instantâneo do mercado para a sincronização do navegador (cache de borda de 4 s: muitos visitantes, uma consulta às fontes). */
export async function GET() {
  const snap = await getLiveSnapshot();
  return NextResponse.json(snap, { headers: { "Cache-Control": "public, s-maxage=4, stale-while-revalidate=10" } });
}
