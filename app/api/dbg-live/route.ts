// TEMP-DEBUG: comparação de fontes em tempo real; removido após o teste
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
async function probe(url: string) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
    const txt = await r.text();
    return { status: r.status, ms: Date.now() - t0, body: txt.slice(0, 1500) };
  } catch (e) { return { err: String(e), ms: Date.now() - t0 }; }
}
export async function GET() {
  const urls: Record<string, string> = {
    ySparkV8: "https://query1.finance.yahoo.com/v8/finance/spark?symbols=USDBRL=X,PETR4.SA,%5EBVSP,BTC-USD&range=1d&interval=5m",
    ySparkV7: "https://query1.finance.yahoo.com/v7/finance/spark?symbols=USDBRL=X,PETR4.SA&range=1d&interval=5m",
    yChartFx: "https://query1.finance.yahoo.com/v8/finance/chart/USDBRL=X?range=1d&interval=1m",
    yChartPetr: "https://query2.finance.yahoo.com/v8/finance/chart/PETR4.SA?range=1d&interval=1m",
    awesome: "https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL",
    binance: "https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22USDTBRL%22,%22BTCBRL%22%5D",
    bcbPtaxDia: "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?@moeda='USD'&@dataInicial='12-14-2026'&@dataFinalCotacao='12-14-2026'&$format=json",
  };
  const out: Record<string, unknown> = { now: new Date().toISOString() };
  await Promise.all(Object.entries(urls).map(async ([k, u]) => { out[k] = await probe(u); }));
  return NextResponse.json(out);
}
