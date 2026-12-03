"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Aviso transparente: o site não usa cookies de rastreamento, só armazenamento local essencial. */
export function CookieNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(localStorage.getItem("mx-cookie-ok") !== "1");
    } catch {
      setShow(true);
    }
  }, []);
  if (!show) return null;
  const close = () => {
    try { localStorage.setItem("mx-cookie-ok", "1"); } catch {}
    setShow(false);
  };
  return (
    <div className="cookie" role="region" aria-label="Aviso de cookies">
      <p>
        <strong>Sem rastreamento.</strong> Este site não usa cookies de publicidade nem de análise. Guardamos no seu navegador
        só preferências essenciais, como esta. <Link href="/privacidade#cookies">Saiba mais</Link>
      </p>
      <button type="button" className="btn btn-ghost" onClick={close}>Entendi</button>
    </div>
  );
}
