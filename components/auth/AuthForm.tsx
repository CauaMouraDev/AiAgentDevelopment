"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { LEGAL } from "@/content/site";
import { supabaseBrowser } from "@/lib/supabase/client";
import { authError } from "./authErrors";
import { loadProviders, useProviders } from "@/lib/supabase/providers";

type Mode = "entrar" | "criar" | "recuperar";
type Status = { kind: "idle" | "busy" | "ok" | "error"; msg?: string };

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden width="18" height="18">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>
);
const AppleIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden width="18" height="18" fill="currentColor">
    <path d="M16.37 12.7c-.03-2.6 2.12-3.85 2.22-3.91-1.21-1.77-3.09-2.01-3.76-2.04-1.6-.16-3.12.94-3.93.94-.81 0-2.06-.92-3.39-.89-1.74.03-3.35 1.01-4.25 2.57-1.81 3.14-.46 7.79 1.3 10.34.86 1.25 1.89 2.65 3.23 2.6 1.3-.05 1.79-.84 3.36-.84 1.57 0 2.01.84 3.38.81 1.4-.03 2.28-1.27 3.13-2.52.99-1.45 1.39-2.85 1.42-2.92-.03-.01-2.72-1.04-2.71-4.14zM13.79 5.07c.71-.86 1.19-2.06 1.06-3.25-1.02.04-2.26.68-3 1.54-.66.76-1.23 1.98-1.08 3.15 1.14.09 2.31-.58 3.02-1.44z" />
  </svg>
);

export function AuthForm() {
  const id = useId();
  const router = useRouter();
  const params = useSearchParams();
  const supabase = supabaseBrowser();
  const rawNext = params.get("next");
  const next = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/conta";
  const cb = `/auth/callback${next !== "/conta" ? `?next=${encodeURIComponent(next)}` : ""}`;
  const [mode, setMode] = useState<Mode>(params.get("modo") === "criar" ? "criar" : "entrar");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [status, setStatus] = useState<Status>(
    params.get("erro") ? { kind: "error", msg: "O link expirou ou o login foi cancelado. Tente de novo." } : { kind: "idle" },
  );

  // Quem já está logado vai direto para a conta
  useEffect(() => {
    supabase?.auth.getUser().then(({ data }) => { if (data.user) router.replace(next); });
  }, [supabase, router, next]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  // Sem as chaves do Supabase o formulário aparece completo, mas avisa que o acesso ainda não está ativo
  const offline = !supabase;
  const OFFLINE_MSG = "O cadastro e o login estão sendo ativados e ainda não aceitam acessos. Tente novamente em breve.";
  const busy = status.kind === "busy";
  // Google/Apple só ficam clicáveis quando estão ligados no Supabase (evita a página de erro crua do provedor)
  const providers = useProviders();
  const soon = (p: "google" | "apple") => providers !== null && !providers[p];
  const LABEL = { google: "Google", apple: "Apple" } as const;

  async function oauth(provider: "google" | "apple") {
    if (!supabase) { setStatus({ kind: "error", msg: OFFLINE_MSG }); return; }
    const live = await loadProviders();
    if (live && !live[provider]) {
      setStatus({ kind: "error", msg: `O acesso com ${LABEL[provider]} está sendo ativado. Por enquanto, entre ou crie sua conta com e-mail e senha.` });
      return;
    }
    if (mode === "criar" && !terms) { setStatus({ kind: "error", msg: "Para criar a conta, aceite os Termos de Uso e a Política de Privacidade." }); return; }
    setStatus({ kind: "busy" });
    // Registra o aceite para gravar no perfil quando a pessoa voltar do Google/Apple
    try { localStorage.setItem("mx-terms-pending", LEGAL.atualizadoEm); } catch {}
    // O aceite dos Termos viaja no endereço de retorno e é gravado no perfil pelo /auth/callback
    const ret = new URL(`${origin}${cb}`);
    if (terms) ret.searchParams.set("terms", LEGAL.atualizadoEm);
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: ret.toString() } });
    if (error) setStatus({ kind: "error", msg: authError(error.message) });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setStatus({ kind: "error", msg: "Informe um e-mail válido." }); return; }
    if (mode === "recuperar") {
      if (!supabase) { setStatus({ kind: "error", msg: OFFLINE_MSG }); return; }
      setStatus({ kind: "busy" });
      const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: `${origin}/auth/callback?next=/conta/senha` });
      // Mesma resposta exista ou não a conta, para não revelar quais e-mails estão cadastrados
      setStatus(error && !/rate/i.test(error.message) ? { kind: "error", msg: authError(error.message) }
        : { kind: "ok", msg: "Se houver uma conta com este e-mail, você vai receber um link para criar uma nova senha." });
      return;
    }
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      setStatus({ kind: "error", msg: "A senha precisa ter pelo menos 8 caracteres, com letras e números." }); return;
    }
    if (mode === "criar") {
      if (!name.trim()) { setStatus({ kind: "error", msg: "Informe seu nome." }); return; }
      if (!terms) { setStatus({ kind: "error", msg: "Para criar a conta, aceite os Termos de Uso e a Política de Privacidade." }); return; }
      if (!supabase) { setStatus({ kind: "error", msg: OFFLINE_MSG }); return; }
      setStatus({ kind: "busy" });
      const { data, error } = await supabase.auth.signUp({
        email: mail, password,
        options: { emailRedirectTo: `${origin}${cb}`, data: { full_name: name.trim(), terms_version: LEGAL.atualizadoEm } },
      });
      if (error) { setStatus({ kind: "error", msg: authError(error.message) }); return; }
      if (data.session) { router.replace(next); return; }
      setStatus({ kind: "ok", msg: `Conta criada! Enviamos um link de confirmação para ${mail}. Abra o e-mail para ativar o acesso.` });
      setPassword("");
      return;
    }
    if (!supabase) { setStatus({ kind: "error", msg: OFFLINE_MSG }); return; }
    setStatus({ kind: "busy" });
    const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
    if (error) { setStatus({ kind: "error", msg: authError(error.message) }); return; }
    router.replace(next);
    router.refresh();
  }

  const switchTo = (m: Mode) => { setMode(m); setStatus({ kind: "idle" }); };

  return (
    <div className="auth-card card">
      <h1 className="auth-title">{mode === "criar" ? "Criar conta" : mode === "recuperar" ? "Recuperar senha" : "Entrar"}</h1>
      <p className="auth-lead muted">
        {mode === "criar" ? "Crie sua conta grátis com Google, Apple ou e-mail." : mode === "recuperar" ? "Enviaremos um link para você criar uma nova senha."
          : <>Ainda não tem conta? <button type="button" className="link-btn" onClick={() => switchTo("criar")}>Registre-se grátis</button></>}
      </p>
      {offline && <p className="notice notice-info auth-offline" role="note">{OFFLINE_MSG}</p>}
      {mode !== "recuperar" && (
        <div className="auth-tabs" role="tablist" aria-label="Acesso">
          <button type="button" role="tab" aria-selected={mode === "entrar"} className={mode === "entrar" ? "is-on" : ""} onClick={() => switchTo("entrar")}>Entrar</button>
          <button type="button" role="tab" aria-selected={mode === "criar"} className={mode === "criar" ? "is-on" : ""} onClick={() => switchTo("criar")}>Criar conta</button>
        </div>
      )}

      {mode !== "recuperar" && (
        <>
          <div className="auth-social">
            <button type="button" className={`auth-btn auth-google ${soon("google") ? "is-soon" : ""}`} onClick={() => oauth("google")} disabled={busy}
              aria-describedby={soon("google") ? `${id}-soon` : undefined}><GoogleIcon /> Continuar com Google{soon("google") && <span className="auth-soon">em breve</span>}</button>
            <button type="button" className={`auth-btn auth-apple ${soon("apple") ? "is-soon" : ""}`} onClick={() => oauth("apple")} disabled={busy}
              aria-describedby={soon("apple") ? `${id}-soon` : undefined}><AppleIcon /> Continuar com Apple{soon("apple") && <span className="auth-soon">em breve</span>}</button>
            {(soon("google") || soon("apple")) && <p id={`${id}-soon`} className="sr-only">Ainda não disponível. Use e-mail e senha.</p>}
          </div>
          <div className="auth-sep"><span>ou com e-mail</span></div>
        </>
      )}

      <form onSubmit={submit} noValidate>
        {mode === "criar" && (
          <div className="field">
            <label htmlFor={`${id}-name`}>Nome</label>
            <input id={`${id}-name`} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
          </div>
        )}
        <div className="field">
          <label htmlFor={`${id}-email`}>E-mail</label>
          <input id={`${id}-email`} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        {mode !== "recuperar" && (
          <div className="field">
            <label htmlFor={`${id}-pass`}>Senha</label>
            <input id={`${id}-pass`} type="password" autoComplete={mode === "criar" ? "new-password" : "current-password"} minLength={8}
              value={password} onChange={(e) => setPassword(e.target.value)} required aria-describedby={mode === "criar" ? `${id}-passhint` : undefined} />
            {mode === "criar" && <small id={`${id}-passhint`} className="dim">Mínimo de 8 caracteres, com letras e números.</small>}
          </div>
        )}
        {mode === "criar" && (
          <label className="nl-consent" htmlFor={`${id}-terms`}>
            <input id={`${id}-terms`} type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <span>Li e aceito os <Link href="/termos">Termos de Uso</Link> e a <Link href="/privacidade">Política de Privacidade</Link>. Tenho 18 anos ou mais.</span>
          </label>
        )}
        <button className="btn btn-primary auth-submit" disabled={busy}>
          {busy ? "Aguarde..." : mode === "criar" ? "Criar conta" : mode === "recuperar" ? "Enviar link" : "Entrar"}
        </button>
      </form>

      <p role="status" aria-live="polite" className={`auth-msg ${status.kind === "ok" ? "up" : status.kind === "error" ? "down" : "sr-only"}`}>{status.msg ?? ""}</p>

      <div className="auth-links">
        {mode === "entrar" && <button type="button" className="link-btn" onClick={() => switchTo("recuperar")}>Esqueci minha senha</button>}
        {mode === "criar" && <span className="dim">Já tem conta? <button type="button" className="link-btn" onClick={() => switchTo("entrar")}>Entrar</button></span>}
        {mode === "recuperar" && <button type="button" className="link-btn" onClick={() => switchTo("entrar")}>Voltar para o login</button>}
      </div>
      {mode !== "recuperar" && (
        <p className="dim auth-legal">
          Ao continuar com Google ou Apple você {mode === "criar" ? "também precisa aceitar" : "concorda com"} os <Link href="/termos">Termos</Link> e
          a <Link href="/privacidade">Política de Privacidade</Link>. Recebemos só nome, e-mail e foto de perfil.
        </p>
      )}
    </div>
  );
}
