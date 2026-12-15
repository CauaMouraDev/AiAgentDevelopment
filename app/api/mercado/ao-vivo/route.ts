import { NextResponse } from "next/server";
import { getLiveSnapshot } from "@/lib/live-snapshot";

export const dynamic = "force-dynamic";

/** Instantâneo do mercado para a sincronização do navegador (cache de borda de 15 s). */
export async function GET() {
  const snap = await getLiveSnapshot();
  return NextResponse.json(snap, { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } });
}
