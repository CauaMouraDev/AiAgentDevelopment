// TEMP-DEBUG: removido após conferir o formato das fontes
import { NextResponse } from "next/server";
import { fetchText, parseTable } from "@/lib/fundamentals";
export const dynamic = "force-dynamic";
export async function GET() {
  const out: Record<string, unknown> = {};
  try { const s = parseTable(await fetchText("https://www.fundamentus.com.br/resultado.php")); out.sh = s.head; out.sr = s.rows.filter((r) => ["PETR4", "ITUB4"].includes(r[0])); } catch (e) { out.se = String(e); }
  try { const html = await fetchText("https://www.fundamentus.com.br/fii_resultado.php"); const f = parseTable(html); out.fh = f.head; out.fr = f.rows.filter((r) => r.some((c) => ["HGLG11", "MXRF11"].includes(c))); out.fraw = html.slice(html.indexOf("<thead"), html.indexOf("<thead") + 2500); const i = html.indexOf("MXRF11"); out.mx = html.slice(Math.max(0, i - 300), i + 1200); } catch (e) { out.fe = String(e); }
  try {
    const q = Buffer.from(JSON.stringify({ language: "pt-br", pageNumber: 1, pageSize: 120 })).toString("base64");
    const r = await fetch("https://sistemaswebb3-listados.b3.com.br/listedCompaniesProxy/CompanyCall/GetInitialCompanies/" + q, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }, cache: "no-store" });
    const t = await r.text(); out.b3 = { status: r.status, len: t.length, head: t.slice(0, 1200) };
  } catch (e) { out.be = String(e); }
  return NextResponse.json(out);
}
