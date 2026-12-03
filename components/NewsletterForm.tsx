"use client";

import Link from "next/link";
import { useId, useState } from "react";

export function NewsletterForm({ mode = "subscribe" }: { mode?: "subscribe" | "unsubscribe" }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<{ kind: "idle" | "ok" | "error" | "busy"; msg?: string }>({ kind: "idle" });
  const sub = mode === "subscribe";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sub && !consent) {
      setStatus({ kind: "error", msg: "Para receber a newsletter, marque a caixa de consentimento." });
      return;
    }
    setStatus({ kind: "busy" });
    const res = await fetch(sub ? "/api/newsletter/subscribe" : "/api/newsletter/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub ? { email, consent } : { email }),
    }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (res?.ok) {
      setStatus({
        kind: "ok",
        msg: sub ? "Inscrição registrada. Você pode cancelar quando quiser." : "Pronto: se este e-mail estava inscrito, ele foi removido da lista.",
      });
      setEmail("");
      setConsent(false);
    } else setStatus({ kind: "error", msg: data?.error ?? "Não foi possível concluir agora." });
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
    </form>
  );
}
