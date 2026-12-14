// TEMP-DEBUG: comparação de fontes em tempo real; removido após o teste
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
async function probe(url: string) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
    const txt = await r.text();
    return { status: r.status, ms: Date.now() - t0, body: txt.slice(0, 2500) };
  } catch (e) { return { err: String(e), ms: Date.now() - t0 }; }
}
export async function GET() {
  const urls: Record<string, string> = {
    tdJson: "https://www.tesourodireto.com.br/json/br/com/b3/tesourodireto/service/api/treasurybondsinfo.json",
    tdJson2: "https://www.tesourodireto.com.br/o/rentabilidade/investir",
    brapiList: "https://brapi.dev/api/quote/list?type=stock&sortBy=volume&sortOrder=desc&limit=5",
    ySpark: "https://query1.finance.yahoo.com/v7/finance/spark?symbols=CMIG4.SA,ABEV3.SA,PETR4.SA,ITUB4.SA,VALE3.SA&range=1d&interval=5m",
  };
  const out: Record<string, unknown> = { now: new Date().toISOString() };
  await Promise.all(Object.entries(urls).map(async ([k, u]) => { out[k] = await probe(u); }));
  return NextResponse.json(out);
}
