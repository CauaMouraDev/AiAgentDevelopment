"use client";

import { useEffect, useState } from "react";
import { SESSIONS, sessionStatus } from "@/lib/market-hours";

/** Relógio das bolsas pelo mundo: aberta ou fechada, quanto do pregão já passou e quanto falta. */
export function MarketSessions() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const rows = now ? SESSIONS.map((s) => ({ s, st: sessionStatus(s, now) })) : null;
  const openN = rows?.filter((r) => r.st.open).length ?? 0;

  return (
    <>
      <p className="sess-sum">
        {rows ? <><strong>{openN}</strong> de {SESSIONS.length} bolsas abertas agora · cripto negocia 24 h</> : "Calculando horários…"}
      </p>
      <ul className="sess">
        {SESSIONS.map((s, i) => {
          const st = rows?.[i].st;
          return (
            <li key={s.id} className={st?.open ? "is-open" : ""}>
              <span className="sess-led" aria-hidden />
              <span className="sess-name" title={st?.detail}><strong>{s.name}</strong><span className="dim">{s.city}</span></span>
              <span className="sess-time mono">{st?.hhmm ?? "--:--"}</span>
              <span className="sess-track" aria-hidden><i style={{ transform: `scaleX(${st?.progress ?? 0})` }} /></span>
              <span className="sess-state">
                <span className={st?.open ? "up" : "dim"}>{st ? ({ open: "Aberta", closing: "Leilão", break: "Intervalo", pre: "Pré-abertura", closed: "Fechada" } as const)[st.phase] : "…"}</span>
                <span className="dim">{st ? (st.phase === "closed" && st.detail.startsWith("feriado") ? `${st.detail} · ${st.label}` : st.label) : ""}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
