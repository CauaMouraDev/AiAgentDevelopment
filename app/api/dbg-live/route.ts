// TEMP-DEBUG: comparação de fontes em tempo real; removido após o teste
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
export async function GET() {
  const out: Record<string, unknown> = { now: new Date().toISOString() };
  try {
    const r = await fetch("https://www.tesourodireto.com.br/o/rentabilidade/investir", { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store" });
    const j = await r.json();
    out.tdKeys = Object.keys(j);
    for (const k of Object.keys(j)) { const v = j[k]; out["td_" + k] = Array.isArray(v) ? { n: v.length, first: v[0], names: v.map((x: Record<string, unknown>) => x.treasuryBondName) } : v; }
  } catch (e) { out.tdErr = String(e); }
  try {
    const r = await fetch("https://brapi.dev/api/quote/list?type=stock&sortBy=volume&sortOrder=desc&limit=5", { headers: { "User-Agent": UA, Authorization: `Bearer ${process.env.BRAPI_TOKEN ?? ""}` }, cache: "no-store" });
    out.brapi = { status: r.status, body: (await r.text()).slice(0, 800) };
  } catch (e) { out.brapiErr = String(e); }
  try {
    const r = await fetch("https://query1.finance.yahoo.com/v7/finance/spark?symbols=CMIG4.SA,ABEV3.SA,PETR4.SA,VALE3.SA,%5EBVSP,USDBRL=X&range=1d&interval=5m", { headers: { "User-Agent": UA }, cache: "no-store" });
    const j = await r.json() as { spark: { result: Array<{ symbol: string; response: Array<{ meta: Record<string, unknown> }> }> } };
    out.spark = j.spark.result.map((x) => ({ s: x.symbol, p: x.response[0].meta.regularMarketPrice, c: x.response[0].meta.regularMarketChangePercent, t: new Date(Number(x.response[0].meta.regularMarketTime) * 1000).toISOString() }));
  } catch (e) { out.sparkErr = String(e); }
  return NextResponse.json(out);
}
