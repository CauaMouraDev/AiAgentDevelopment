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
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Cadastro com Google/Apple: grava a versão dos Termos aceita na tela de cadastro (só se ainda não houver)
      const terms = url.searchParams.get("terms");
      if (terms && /^\d{2}\/\d{2}\/\d{4}$/.test(terms) && data.user) {
        await supabase.from("profiles").update({ terms_version: terms, terms_accepted_at: new Date().toISOString() })
          .eq("id", data.user.id).is("terms_version", null);
      }
      return NextResponse.redirect(new URL(dest, url.origin));
    }
  }
  return NextResponse.redirect(new URL("/entrar?erro=callback", url.origin));
}
