"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { Chat } from "./Chat";

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  if (pathname.startsWith("/agente")) return null;
  return (
    <>
      {open && (
        <div className="widget-panel" role="dialog" aria-label="FinAgent AI">
          <div className="widget-head">
            <strong>FinAgent AI</strong>
            <button onClick={() => setOpen(false)} aria-label="Fechar">×</button>
          </div>
          <Chat compact />
        </div>
      )}
      <button className="widget-button" onClick={() => setOpen((o) => !o)} aria-label={open ? "Fechar FinAgent AI" : "Abrir FinAgent AI"}>
        <img src="/logo-mark.png" alt="" />
      </button>
    </>
  );
}
