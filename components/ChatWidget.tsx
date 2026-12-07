"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Chat } from "./Chat";

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const btnRef = useRef<HTMLButtonElement>(null);

  // Ao abrir, foco no campo de pergunta; Esc fecha e devolve o foco ao botão
  useEffect(() => {
    if (!open) return;
    document.getElementById("chat-input-w")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (pathname.startsWith("/agente")) return null;
  return (
    <>
      {/* Fica montado para animar a saída e manter a conversa ao fechar e reabrir */}
      <div id="finagent-panel" className="widget-panel" role="dialog" aria-label="FinAgent AI" data-open={open || undefined} inert={!open}>
          <div className="widget-head">
            <strong>FinAgent AI</strong>
            <button onClick={() => { setOpen(false); btnRef.current?.focus(); }} aria-label="Fechar FinAgent AI">×</button>
          </div>
          <Chat compact />
      </div>
      <button ref={btnRef} className="widget-button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="finagent-panel"
        aria-label={open ? "Fechar FinAgent AI" : "Abrir FinAgent AI, assistente de educação financeira"}>
        <img src="/logo-mark.png" alt="" width={50} height={50} />
      </button>
    </>
  );
}
