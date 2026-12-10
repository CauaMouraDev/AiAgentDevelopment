"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { authError } from "./authErrors";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Nova senha, depois do link de recuperação enviado por e-mail. */
export function NewPasswordForm() {
  const id = useId();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = supabaseBrowser();
    if (!supabase) { setMsg({ ok: false, text: "O login ainda está sendo ativado. Tente novamente em breve." }); return; }
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      setMsg({ ok: false, text: "A senha precisa ter pelo menos 8 caracteres, com letras e números." }); return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: authError(error.message) }); return; }
    setMsg({ ok: true, text: "Senha atualizada." });
    setTimeout(() => router.replace("/conta"), 900);
  }

  return (
    <div className="container section-tight auth-page">
      <div className="auth-card card">
        <h1 className="auth-title">Criar nova senha</h1>
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor={`${id}-pass`}>Nova senha</label>
            <input id={`${id}-pass`} type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
            <small className="dim">Mínimo de 8 caracteres, com letras e números.</small>
          </div>
          <button className="btn btn-primary auth-submit" disabled={busy}>Salvar nova senha</button>
        </form>
        <p role="status" aria-live="polite" className={`auth-msg ${msg ? (msg.ok ? "up" : "down") : "sr-only"}`}>{msg?.text ?? ""}</p>
      </div>
    </div>
  );
}
