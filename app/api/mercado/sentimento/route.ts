import { NextResponse } from "next/server";
import { getSentiment } from "@/lib/sentiment";
import { getDollarSeries, getMacroIndicators } from "@/lib/market";

export const revalidate = 900;

/** Índices de medo e ganância (B3, EUA e cripto) com componentes, fonte e data de cada um. */
export async function GET() {
  const [s, dollar, macro] = await Promise.all([getSentiment(), getDollarSeries(), getMacroIndicators()]);
  // Estado das fontes do Banco Central usadas no termômetro B3 (sem dados sensíveis)
  const bcb = {
    cdi: macro.cdi.ok ? { ok: true, at: macro.cdi.data.referenceDate } : { ok: false, error: macro.cdi.error },
    dolar: dollar.ok ? { ok: true, points: dollar.data.length } : { ok: false, error: dollar.error },
  };
  return NextResponse.json({ ...s, fontes: { bcb } }, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
}
