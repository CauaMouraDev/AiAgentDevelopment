"use client";

import { useEffect, useRef, useState } from "react";
import { FinAgentLogo, type FinAgentLogoHandle } from "./FinAgentLogo";

/**
 * Abertura do FinAgent: o núcleo hexagonal se sintetiza em cubinhos e faz uma consulta (gira e fica esmeralda), o nome aparece e as fontes de
 * dados acendem uma a uma; depois a cortina sobe e mostra o chat.
 * Não bloqueia: um clique pula, e com movimento reduzido ela não aparece.
 * `short` toca uma versão rápida (para quem já viu a abertura nesta sessão).
 */
const SOURCES = ["Banco Central", "B3", "Cripto"];

export function AgentIntro({ size = 120, short = false, onDone }: { size?: number; short?: boolean; onDone?: () => void }) {
  const [phase, setPhase] = useState<"in" | "out" | "done">("in");
  const coin = useRef<FinAgentLogoHandle>(null);
  const total = short ? 900 : 2300;

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
    if (calm) { setPhase("done"); onDone?.(); return; }
    if (short) coin.current?.analyze(); else coin.current?.assemble(true);
    const t1 = setTimeout(() => setPhase("out"), total - 320);
    const t2 = setTimeout(() => { setPhase("done"); onDone?.(); }, total);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "done") return null;
  return (
    <div className={`agent-intro${short ? " is-short" : ""}`} data-phase={phase} aria-hidden="true"
      onClick={() => { setPhase("done"); onDone?.(); }}>
      <span className="agent-intro-scan" />
      <FinAgentLogo ref={coin} size={size} assemblyDuration={0.9} analyzeDuration={short ? 0.9 : 1.3} />
      <div className="agent-intro-title">FinAgent <span>AI</span></div>
      {!short && (
        <ul className="agent-intro-steps">
          {SOURCES.map((s, i) => (
            <li key={s} style={{ animationDelay: `${520 + i * 170}ms` }}>{s}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
