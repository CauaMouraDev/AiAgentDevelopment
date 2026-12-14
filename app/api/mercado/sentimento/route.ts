import { NextResponse } from "next/server";
import { getSentiment } from "@/lib/sentiment";

export const revalidate = 900;

/** Índices de medo e ganância (B3, EUA e cripto) com componentes, fonte e data de cada um. */
export async function GET() {
  const s = await getSentiment();
  return NextResponse.json(s, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
}
