// Rota temporária de diagnóstico de fontes públicas (será removida).
export const dynamic = "force-dynamic";
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64");
const URLS = [
  "https://query1.finance.yahoo.com/v8/finance/chart/IFIX.SA?range=5d&interval=1d",
  "https://query2.finance.yahoo.com/v8/finance/chart/%5EIFIX?range=5d&interval=1d",
  "https://query2.finance.yahoo.com/v1/finance/search?q=IFIX&quotesCount=5",
  "https://cotacao.b3.com.br/mds/api/v1/DerivativeQuotation/DI1",
  "https://cotacao.b3.com.br/mds/api/v1/instrumentQuotation/IFIX",
  "https://cotacao.b3.com.br/mds/api/v1/InstrumentQuotation/IFIX",
  `https://sistemaswebb3-listados.b3.com.br/indexStatisticsProxy/IndexCall/GetPortfolioDay/${b64({ index: "IFIX", language: "pt-br", year: "2026" })}`,
  `https://sistemaswebb3-listados.b3.com.br/indexStatisticsProxy/IndexCall/GetDownloadPortfolioDay/${b64({ index: "IFIX", language: "pt-br", year: "2026" })}`,
  "https://www2.bmf.com.br/pages/portal/bmfbovespa/lumis/lum-taxas-referenciais-bmf-ptBR.asp?Data=18/12/2026&Data1=20261218&slcTaxa=PRE",
];
export async function GET() {
  const out = await Promise.all(URLS.map(async (u) => {
    try {
      const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36", Accept: "*/*" }, signal: AbortSignal.timeout(12000), cache: "no-store" });
      const t = await r.text();
      return { u, s: r.status, len: t.length, head: t.slice(0, 900) };
    } catch (e) { return { u, err: String(e) }; }
  }));
  return Response.json(out);
}
