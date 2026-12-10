import { clientIp, rateLimit } from "@/lib/rate-limit";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Exclusão da própria conta (LGPD art. 18, VI). Perfil, perfil de investidor e espaços de gestão caem junto (on delete cascade); as fotos são apagadas antes. */
export async function POST(req: Request) {
  if (!rateLimit(`acc-del:${clientIp(req)}`, 5, 60 * 60 * 1000).allowed) {
    return Response.json({ error: "Muitas tentativas. Tente mais tarde." }, { status: 429 });
  }
  const supabase = await supabaseServer();
  const admin = supabaseAdmin();
  if (!supabase || !admin) return Response.json({ error: "Exclusão indisponível no momento. Escreva ao Encarregado de dados." }, { status: 503 });
  const { data } = await supabase.auth.getUser();
  if (!data.user) return Response.json({ error: "Sessão expirada. Entre de novo." }, { status: 401 });
  // Fotos no Storage não caem em cascata: apaga a pasta da pessoa antes
  const uid = data.user.id;
  const { data: files } = await admin.storage.from("avatars").list(uid, { limit: 100 });
  if (files?.length) await admin.storage.from("avatars").remove(files.map((f) => `${uid}/${f.name}`));
  const { error } = await admin.auth.admin.deleteUser(uid);
  if (error) {
    console.error("Account delete failed", error.message);
    return Response.json({ error: "Não foi possível excluir agora. Tente novamente." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
