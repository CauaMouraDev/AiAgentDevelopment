import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Retorno do Google, da Apple e dos links de confirmação de e-mail: troca o código pela sessão. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/conta";
  const supabase = await supabaseServer();
  if (code && supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(dest, url.origin));
  }
  return NextResponse.redirect(new URL("/entrar?erro=callback", url.origin));
}
