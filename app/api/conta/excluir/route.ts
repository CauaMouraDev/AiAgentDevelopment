import { clientIp, rateLimit } from "@/lib/rate-limit";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Exclusão da própria conta (LGPD art. 18, VI). O perfil cai junto (on delete cascade). */
export async function POST(req: Request) {
  if (!rateLimit(`acc-del:${clientIp(req)}`, 5, 60 * 60 * 1000).allowed) {
    return Response.json({ error: "Muitas tentativas. Tente mais tarde." }, { status: 429 });
  }
  const supabase = await supabaseServer();
  const admin = supabaseAdmin();
  if (!supabase || !admin) return Response.json({ error: "Exclusão indisponível no momento. Escreva ao Encarregado de dados." }, { status: 503 });
  const { data } = await supabase.auth.getUser();
  if (!data.user) return Response.json({ error: "Sessão expirada. Entre de novo." }, { status: 401 });
  const { error } = await admin.auth.admin.deleteUser(data.user.id);
  if (error) {
    console.error("Account delete failed", error.message);
    return Response.json({ error: "Não foi possível excluir agora. Tente novamente." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
