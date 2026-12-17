"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { NewsletterLetter, type LetterHeadline } from "@/components/NewsletterLetter";

/** E-mail inscrito neste aparelho e o token assinado de cancelamento: só para oferecer o cancelamento quando a pessoa voltar. */
export const NL_STORE = "mx-newsletter";
const STORE = NL_STORE;

export type SavedSubscription = { email: string; token: string | null };

/** Lê a inscrição salva; aceita o formato antigo (só o e-mail, sem token). */
export function readSaved(): SavedSubscription | null {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return null;
    if (raw.startsWith("{")) {
      const v = JSON.parse(raw) as Partial<SavedSubscription>;
      return typeof v.email === "string" ? { email: v.email, token: typeof v.token === "string" ? v.token : null } : null;
    }
    return { email: raw, token: null };
  } catch {
    return null;
  }
}

export function forgetSaved() {
  try {
    localStorage.removeItem(STORE);
  } catch {}
}

type Status = { kind: "idle" | "ok" | "error" | "busy"; msg?: string };

export async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  return {
    ok: Boolean(res?.ok),
    token: (data?.token as string | null | undefined) ?? null,
    error: (data?.error as string | undefined) ?? "Não foi possível concluir agora.",
  };
}

export function NewsletterForm({
  headlines,
  readHref,
}: {
  /** Manchetes do dia mostradas dentro da carta de confirmação. */
  headlines?: LetterHeadline[];
  readHref?: string;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // Inscrição feita neste aparelho (mostra a confirmação com a opção de cancelar)
  const [subscribed, setSubscribed] = useState<SavedSubscription | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  useEffect(() => {
    setSubscribed(readSaved());
  }, []);

  function remember(value: SavedSubscription | null) {
    try {
      if (value) localStorage.setItem(STORE, JSON.stringify(value));
      else localStorage.removeItem(STORE);
    } catch {}
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) {
      setStatus({ kind: "error", msg: "Para receber a newsletter, marque a caixa de consentimento." });
      return;
    }
    setStatus({ kind: "busy" });
    const value = email.trim().toLowerCase();
    const r = await post("/api/newsletter/subscribe", { email: value, consent });
    if (!r.ok) {
      setStatus({ kind: "error", msg: r.error });
      return;
    }
    setEmail("");
    setConsent(false);
    const saved = { email: value, token: r.token };
    remember(saved);
    setSubscribed(saved);
    setCancelled(false);
    setConfirming(false);
    setStatus({ kind: "idle" });
  }

  async function cancel() {
    if (!subscribed) return;
    setStatus({ kind: "busy" });
    if (!subscribed.token) {
      setStatus({ kind: "error", msg: "Este aparelho não guardou o link de cancelamento. Use o link de qualquer e-mail da newsletter ou a página Cancelar inscrição." });
      return;
    }
    const r = await post("/api/newsletter/unsubscribe", { token: subscribed.token });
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

  if (subscribed) {
    return (
      <NewsletterLetter email={subscribed.email} headlines={headlines} readHref={readHref}>
        {confirming ? (
          <div className="nl-actions">
            <span>Cancelar a inscrição de {subscribed.email}?</span>
            <button type="button" className="btn btn-danger" onClick={cancel} disabled={status.kind === "busy"}>
              Confirmar cancelamento
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)} disabled={status.kind === "busy"}>
              Manter inscrição
            </button>
          </div>
        ) : (
          <div className="nl-actions">
            <span className="nl-actions-note">Mudou de ideia? Dá para cancelar agora ou quando quiser.</span>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(true)}>
              Cancelar inscrição
            </button>
          </div>
        )}
        <p role="status" aria-live="polite" className={status.kind === "error" ? "down" : "sr-only"}>{status.msg ?? ""}</p>
      </NewsletterLetter>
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
          Receber a newsletter
        </button>
      </div>
      <label className="nl-consent" htmlFor={`${id}-consent`}>
          <input id={`${id}-consent`} type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Quero receber a Monixing Daily por e-mail e li a <Link href="/privacidade">Política de Privacidade</Link>. Usamos
            só o seu e-mail, para enviar a newsletter, e você pode cancelar a qualquer momento.
          </span>
        </label>
      <p id={`${id}-status`} role="status" aria-live="polite" className={status.kind === "ok" ? "up" : status.kind === "error" ? "down" : "sr-only"}>
        {status.msg ?? ""}
      </p>
      {cancelled && <p className="muted nl-again">Quer voltar a receber? É só se inscrever de novo acima.</p>}
      {!cancelled && (
        <p className="muted nl-again">
          Já é inscrito? <Link href="/newsletter/cancelar">Cancelar inscrição</Link>
        </p>
      )}
    </form>
  );
}
