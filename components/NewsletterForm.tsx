"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { IconOk } from "@/components/brand/Icons";

/** E-mail inscrito neste aparelho: só para oferecer o cancelamento quando a pessoa voltar. */
const STORE = "mx-newsletter";

type Status = { kind: "idle" | "ok" | "error" | "busy"; msg?: string };

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  return { ok: Boolean(res?.ok), error: (data?.error as string | undefined) ?? "Não foi possível concluir agora." };
}

export function NewsletterForm({ mode = "subscribe" }: { mode?: "subscribe" | "unsubscribe" }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // Inscrição feita neste aparelho (mostra a confirmação com a opção de cancelar)
  const [subscribed, setSubscribed] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const sub = mode === "subscribe";

  useEffect(() => {
    if (!sub) return;
    try {
      const saved = localStorage.getItem(STORE);
      if (saved) setSubscribed(saved);
    } catch {}
  }, [sub]);

  function remember(value: string | null) {
    try {
      if (value) localStorage.setItem(STORE, value);
      else localStorage.removeItem(STORE);
    } catch {}
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sub && !consent) {
      setStatus({ kind: "error", msg: "Para receber a newsletter, marque a caixa de consentimento." });
      return;
    }
    setStatus({ kind: "busy" });
    const value = email.trim().toLowerCase();
    const r = await post(sub ? "/api/newsletter/subscribe" : "/api/newsletter/unsubscribe", sub ? { email: value, consent } : { email: value });
    if (!r.ok) {
      setStatus({ kind: "error", msg: r.error });
      return;
    }
    setEmail("");
    setConsent(false);
    if (sub) {
      remember(value);
      setSubscribed(value);
      setCancelled(false);
      setConfirming(false);
      setStatus({ kind: "idle" });
    } else {
      remember(null);
      setStatus({ kind: "ok", msg: "Pronto: se este e-mail estava inscrito, ele foi removido da lista." });
    }
  }

  async function cancel() {
    if (!subscribed) return;
    setStatus({ kind: "busy" });
    const r = await post("/api/newsletter/unsubscribe", { email: subscribed });
    if (!r.ok) {
      setStatus({ kind: "error", msg: r.error });
      return;
    }
    remember(null);
    setSubscribed(null);
    setConfirming(false);
    setCancelled(true);
    setStatus({ kind: "ok", msg: "Inscrição cancelada. Você não vai mais receber a Monixing Daily." });
  }

  if (sub && subscribed) {
    return (
      <div className="nl-form nl-done" role="region" aria-labelledby={`${id}-done`}>
        <p id={`${id}-done`} className="nl-done-title">
          <span className="nl-check" aria-hidden><IconOk className="ok-ico" /></span> Inscrição confirmada para <strong>{subscribed}</strong>
        </p>
        <p className="muted nl-done-text">A Monixing Daily chega todo dia útil. Mudou de ideia? Você pode cancelar agora ou quando quiser.</p>
        {confirming ? (
          <div className="nl-actions">
            <span>Cancelar a inscrição de {subscribed}?</span>
            <button type="button" className="btn btn-danger" onClick={cancel} disabled={status.kind === "busy"}>
              Confirmar cancelamento
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)} disabled={status.kind === "busy"}>
              Manter inscrição
            </button>
          </div>
        ) : (
          <div className="nl-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(true)}>
              Cancelar inscrição
            </button>
          </div>
        )}
        <p role="status" aria-live="polite" className={status.kind === "error" ? "down" : "sr-only"}>{status.msg ?? ""}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="nl-form" noValidate>
      <div className="nl-row">
        <div className="nl-field">
          <label htmlFor={`${id}-email`}>Seu e-mail</label>
          <input id={`${id}-email`} type="email" required autoComplete="email" inputMode="email" placeholder="nome@exemplo.com"
            value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby={`${id}-status`} />
        </div>
        <button className="btn btn-primary" disabled={status.kind === "busy"}>
          {sub ? "Receber a newsletter" : "Cancelar inscrição"}
        </button>
      </div>
      {sub && (
        <label className="nl-consent" htmlFor={`${id}-consent`}>
          <input id={`${id}-consent`} type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Quero receber a Monixing Daily por e-mail e li a <Link href="/privacidade">Política de Privacidade</Link>. Usamos
            só o seu e-mail, para enviar a newsletter, e você pode cancelar a qualquer momento.
          </span>
        </label>
      )}
      <p id={`${id}-status`} role="status" aria-live="polite" className={status.kind === "ok" ? "up" : status.kind === "error" ? "down" : "sr-only"}>
        {status.msg ?? ""}
      </p>
      {sub && cancelled && <p className="muted nl-again">Quer voltar a receber? É só se inscrever de novo acima.</p>}
      {sub && !cancelled && (
        <p className="muted nl-again">
          Já é inscrito? <Link href="/newsletter/cancelar">Cancelar inscrição</Link>
        </p>
      )}
    </form>
  );
}
