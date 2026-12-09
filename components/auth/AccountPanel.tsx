"use client";

import type { User } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { authError } from "./authErrors";

type Profile = { full_name: string | null; email: string | null; provider: string | null; created_at: string; terms_version: string | null };
const PROVIDER: Record<string, string> = { email: "E-mail e senha", google: "Google", apple: "Apple" };

export function AccountPanel() {
  const id = useId();
  const router = useRouter();
  const supabase = supabaseBrowser();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) { router.replace("/entrar"); return; }
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) { router.replace("/entrar"); return; }
      setUser(data.user);
      const { data: p } = await supabase.from("profiles").select("full_name,email,provider,created_at,terms_version").eq("id", data.user.id).maybeSingle();
      // Aceite dos termos dado na tela de login antes de ir ao Google/Apple
      let pending: string | null = null;
      try { pending = localStorage.getItem("mx-terms-pending"); localStorage.removeItem("mx-terms-pending"); } catch {}
      if (p && !p.terms_version && pending) {
        await supabase.from("profiles").update({ terms_version: pending, terms_accepted_at: new Date().toISOString() }).eq("id", data.user.id);
        p.terms_version = pending;
      }
      setProfile(p);
      setName(p?.full_name ?? (data.user.user_metadata?.full_name as string) ?? "");
    })();
  }, [supabase, router]);

  if (!user) return <div className="auth-card card" aria-busy="true"><p className="dim">Carregando sua conta...</p></div>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !user) return;
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ full_name: name.trim().slice(0, 80), updated_at: new Date().toISOString() }).eq("id", user.id);
    setBusy(false);
    setMsg(error ? { ok: false, text: authError(error.message) } : { ok: true, text: "Dados salvos." });
  }

  async function logout() {
    await supabase?.auth.signOut();
    router.replace("/");
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const res = await fetch("/api/conta/excluir", { method: "POST" }).catch(() => null);
    if (res?.ok) { await supabase?.auth.signOut(); router.replace("/?conta=excluida"); return; }
    setBusy(false);
    const data = await res?.json().catch(() => null);
    setMsg({ ok: false, text: data?.error ?? "Não foi possível excluir agora. Tente novamente." });
  }

  const provider = PROVIDER[profile?.provider ?? (user.app_metadata?.provider as string) ?? "email"] ?? "E-mail";
  const since = new Date(profile?.created_at ?? user.created_at).toLocaleDateString("pt-BR");

  return (
    <div className="auth-card card">
      <h1 className="auth-title">Minha conta</h1>
      <dl className="acc-info">
        <div><dt>E-mail</dt><dd>{user.email}</dd></div>
        <div><dt>Acesso</dt><dd>{provider}</dd></div>
        <div><dt>Membro desde</dt><dd>{since}</dd></div>
      </dl>
      <form onSubmit={save}>
        <div className="field">
          <label htmlFor={`${id}-name`}>Nome</label>
          <input id={`${id}-name`} autoComplete="name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </div>
        <button className="btn btn-primary" disabled={busy}>Salvar</button>{" "}
        <button type="button" className="btn btn-ghost" onClick={logout}>Sair</button>
      </form>
      <p role="status" aria-live="polite" className={`auth-msg ${msg ? (msg.ok ? "up" : "down") : "sr-only"}`}>{msg?.text ?? ""}</p>

      <details className="acc-danger">
        <summary>Excluir minha conta</summary>
        <p className="dim">Apaga sua conta e o seu perfil de forma definitiva (LGPD, art. 18, VI). Não dá para desfazer.</p>
        {confirmDelete ? (
          <p>
            <button type="button" className="btn acc-del" onClick={remove} disabled={busy}>Sim, excluir definitivamente</button>{" "}
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>Cancelar</button>
          </p>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(true)}>Quero excluir</button>
        )}
      </details>
    </div>
  );
}
