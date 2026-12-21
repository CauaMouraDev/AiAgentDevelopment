"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { FinAgentLogo, type FinAgentLogoHandle } from "./brand/FinAgentLogo";
import { AgentIntro } from "./brand/AgentIntro";

// O chat (e o leitor de Markdown) só é baixado quando a pessoa abre o FinAgent pela primeira vez
const Chat = dynamic(() => import("./Chat").then((m) => m.Chat), { ssr: false, loading: () => <p className="dim" style={{ padding: 16 }}>Carregando o FinAgent…</p> });

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  useEffect(() => { if (open) setUsed(true); }, [open]);
  const [intro, setIntro] = useState<{ key: number; short: boolean } | null>(null);
  const pathname = usePathname();
  const btnRef = useRef<HTMLButtonElement>(null);
  const coinRef = useRef<FinAgentLogoHandle>(null);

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

  function toggle() {
    coinRef.current?.analyze();
    setOpen((o) => {
      const next = !o;
      if (next) {
        // Abertura completa na primeira vez da sessão; depois, a versão curta
        let seen = false;
        try { seen = sessionStorage.getItem("mx-agent-intro") === "1"; sessionStorage.setItem("mx-agent-intro", "1"); } catch {}
        setIntro({ key: Date.now(), short: seen });
      } else setIntro(null);
      return next;
    });
  }

  if (pathname.startsWith("/agente")) return null;
  return (
    <>
      {/* Fica montado para animar a saída e manter a conversa ao fechar e reabrir */}
      <div id="finagent-panel" className="widget-panel" role="dialog" aria-label="FinAgent AI" data-open={open || undefined} inert={!open}>
          <div className="widget-head">
            <strong className="widget-title"><FinAgentLogo size={26} /> FinAgent AI</strong>
            <button onClick={() => { setOpen(false); setIntro(null); btnRef.current?.focus(); }} aria-label="Fechar FinAgent AI">×</button>
          </div>
          <div className="widget-body">
            {used && <Chat compact />}
            {open && intro && <AgentIntro key={intro.key} short={intro.short} size={110} onDone={() => setIntro(null)} />}
          </div>
      </div>
      <button ref={btnRef} className="widget-button" onClick={toggle} aria-expanded={open} aria-controls="finagent-panel"
        aria-label={open ? "Fechar FinAgent AI" : "Abrir FinAgent AI, assistente de educação financeira"}>
        <FinAgentLogo ref={coinRef} size={64} analyzeDuration={1.5} />
      </button>
    </>
  );
}
