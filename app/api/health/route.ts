import { NextResponse } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseEnabled } from "@/lib/supabase/config";
import { supabaseAdmin } from "@/lib/supabase/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const TABLES = ["profiles", "investor_profiles", "newsletter_subscribers", "workspaces"] as const;

/**
 * Diagnóstico da integração: só respostas sim/não, nunca chaves, endereços internos ou contagens de usuários.
 * Abra /api/health no navegador para conferir banco, tabelas e provedores de login.
 */
export async function GET(req: Request) {
  if (!rateLimit(`health:${clientIp(req)}`, 20, 60_000).allowed) return NextResponse.json({ error: "Muitas requisições" }, { status: 429 });

  const admin = supabaseAdmin();
  const tables: Record<string, boolean | null> = {};
  for (const t of TABLES) {
    if (!admin) { tables[t] = null; continue; }
    const { error } = await admin.from(t).select("*", { head: true, count: "planned" });
    tables[t] = !error;
  }

  // Configuração pública do Auth (a mesma que o navegador já consegue ler com a chave pública)
  let providers: { email: boolean; google: boolean; apple: boolean } | null = null;
  if (supabaseEnabled) {
    try {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY }, cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const s = (await r.json()) as { external?: Record<string, boolean> };
        providers = { email: Boolean(s.external?.email), google: Boolean(s.external?.google), apple: Boolean(s.external?.apple) };
      }
    } catch {}
  }

  const ok = supabaseEnabled && Boolean(admin) && Object.values(tables).every(Boolean);
  return NextResponse.json(
    {
      ok,
      supabase: { publicKeys: supabaseEnabled, serverKey: Boolean(admin), database: Boolean(process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL) },
      tables,
      avatarStorage: admin ? !(await admin.storage.getBucket("avatars")).error : null,
      loginProviders: providers,
      checkedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
