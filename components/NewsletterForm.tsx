"use client";

import { useState } from "react";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<{ kind: "idle" | "ok" | "error" | "busy"; msg?: string }>({ kind: "idle" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus({ kind: "busy" });
    const res = await fetch("/api/newsletter/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (res?.ok) {
      setStatus({ kind: "ok", msg: "Inscrição confirmada! Você vai receber a Monixing Daily." });
      setEmail("");
    } else setStatus({ kind: "error", msg: data?.error ?? "Não foi possível inscrever agora." });
  }

  return (
    <form onSubmit={submit} style={{ maxWidth: 520, margin: "0 auto" }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <label htmlFor="nl-email" className="sr-only">E-mail</label>
        <input id="nl-email" type="email" required placeholder="seu@email.com" value={email}
          onChange={(e) => setEmail(e.target.value)} style={{ flex: "1 1 240px" }} />
        <button className="btn btn-primary" disabled={status.kind === "busy"}>Quero receber</button>
      </div>
      {status.msg && <p className={status.kind === "ok" ? "up" : "down"} style={{ marginTop: 10, fontSize: "0.9rem" }}>{status.msg}</p>}
    </form>
  );
}
