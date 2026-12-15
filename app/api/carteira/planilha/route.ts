import { NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/**
 * Baixa uma planilha do Google Sheets compartilhada por link e devolve o arquivo .xlsx para ser lido
 * no navegador. O Google não permite que o navegador baixe direto (CORS), por isso passa por aqui.
 * O conteúdo não é salvo nem registrado: só repassado. Aceita apenas o ID de uma planilha do Google.
 */
export const dynamic = "force-dynamic";
const MAX = 5 * 1024 * 1024;

export async function GET(req: Request) {
  const rl = rateLimit(`planilha:${clientIp(req)}`, 10, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Muitas importações seguidas. Tente em um minuto." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } });
  const raw = new URL(req.url).searchParams.get("u") ?? "";
  const id = raw.match(/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,100})/)?.[1] ?? (/^[A-Za-z0-9_-]{20,100}$/.test(raw) ? raw : null);
  if (!id) return NextResponse.json({ error: "Cole o link de uma planilha do Google Sheets (docs.google.com/spreadsheets/...)." }, { status: 400 });
  try {
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, { redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(15_000) });
    const type = r.headers.get("content-type") ?? "";
    if (r.status === 404) return NextResponse.json({ error: "Planilha não encontrada. Confira o link." }, { status: 404 });
    if (!r.ok || !/spreadsheetml|octet-stream/.test(type)) {
      return NextResponse.json({ error: "Não consegui abrir a planilha. No Google Sheets, clique em Compartilhar e escolha “Qualquer pessoa com o link: leitor”." }, { status: 403 });
    }
    const len = Number(r.headers.get("content-length") ?? 0);
    if (len > MAX) return NextResponse.json({ error: "Planilha grande demais (limite de 5 MB)." }, { status: 413 });
    const buf = await r.arrayBuffer();
    if (buf.byteLength > MAX) return NextResponse.json({ error: "Planilha grande demais (limite de 5 MB)." }, { status: 413 });
    return new NextResponse(buf, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "O Google Sheets não respondeu agora. Tente de novo ou baixe a planilha como .xlsx." }, { status: 502 });
  }
}
