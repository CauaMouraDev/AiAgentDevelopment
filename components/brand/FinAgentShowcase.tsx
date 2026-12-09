"use client";

import { useRef, useState } from "react";
import { FinAgentLogo, type FinAgentLogoHandle, type FinAgentStatus } from "./FinAgentLogo";

const STATUS: Record<FinAgentStatus, string> = {
  assembling: "Treinando rede neural • conectando sinapses...",
  reading: "Lendo contexto • Selic, CDI, IPCA, B3...",
  thinking: "FinAgent AI • Raciocinando sobre sua estratégia...",
  answering: "Respondendo • recomendação pronta",
  idle: "FinAgent pronto • Passe o mouse ou toque para consultar",
};

/**
 * Vitrine do logo do FinAgent AI: forma o núcleo a partir de uma rede neural ao aparecer e faz uma consulta sozinho
 * (lê sinais financeiros, raciocina e responde). Depois, a cada passada do mouse (ou toque),
 * alterna entre consultar e treinar a rede de novo.
 */
export function FinAgentShowcase({ size = 340 }: { size?: number }) {
  const logo = useRef<FinAgentLogoHandle>(null);
  const [status, setStatus] = useState<FinAgentStatus>("idle");
  const introDone = useRef(false);
  const busy = useRef(true);
  const nextAssemble = useRef(false);
  const play = () => {
    if (busy.current) return;
    if (nextAssemble.current) logo.current?.assemble();
    else logo.current?.analyze();
    nextAssemble.current = !nextAssemble.current;
  };
  const onStatus = (s: FinAgentStatus) => {
    if (s !== "idle") introDone.current = true;
    busy.current = s !== "idle" || !introDone.current;
    setStatus(s);
  };
  return (
    <div className="fa-show">
      <div className="fa-show-name">FINAGENT <span>AI ADVISOR</span></div>
      <div className={`logo-show-status fa-status is-${status}`} aria-live="polite">
        <span className="logo-show-dot" aria-hidden />
        {STATUS[status]}
      </div>
      <div className="logo-show-hit" onPointerEnter={(e) => e.pointerType === "mouse" && play()} onClick={play}>
        <FinAgentLogo ref={logo} size={size} variant="full" intro autoAnalyze onStatus={onStatus} className="logo-show-canvas"
          label="Logo do FinAgent AI: escudo hexagonal com núcleo holográfico, visor e ondas de voz; ao passar o mouse, o agente lê dados financeiros, pensa e responde." />
      </div>
    </div>
  );
}
