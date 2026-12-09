"use client";

import { useRef, useState } from "react";
import { FinAgentLogo, type FinAgentLogoHandle, type FinAgentStatus } from "./FinAgentLogo";

const STATUS: Record<FinAgentStatus, string> = {
  assembling: "Sintetizando matriz neural FinAgent AI...",
  processing: "FinAgent AI • Sinapses azuis em processamento...",
  idle: "FinAgent AI Online • Clique para ativar sinapses",
};

/**
 * Vitrine holográfica do FinAgent AI: nome e selo no topo, status ao vivo, o logo no centro e os comandos embaixo.
 * Ao aparecer, o núcleo se monta em cubinhos e ativa as sinapses sozinho. Clicar no logo ou em
 * "Ativar Sinapses" dispara uma consulta; "Sintetizar Núcleo 3D" monta o núcleo de novo.
 */
export function FinAgentShowcase({ size = 360 }: { size?: number }) {
  const logo = useRef<FinAgentLogoHandle>(null);
  const [status, setStatus] = useState<FinAgentStatus>("idle");
  return (
    <div className="fa-show">
      <div className="fa-show-head">
        <div className="fa-show-name">FINAGENT <span>AI ADVISOR</span></div>
        <div className={`fa-glass fa-status is-${status}`} aria-live="polite">
          <span className="fa-status-dot" aria-hidden />
          {STATUS[status]}
        </div>
      </div>
      <div className="fa-show-stage" onClick={() => logo.current?.analyze()}>
        <FinAgentLogo ref={logo} size={size} variant="full" intro autoAnalyze onStatus={setStatus} className="fa-show-canvas"
          label="Logo do FinAgent AI: escudo hexagonal com uma esfera de neurônios azuis e o visor FIN·AI com ondas de voz." />
      </div>
      <div className="fa-show-actions">
        <button type="button" className="fa-glass fa-btn" onClick={() => logo.current?.analyze()}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="22" /></svg>
          Ativar Sinapses FinAgent
        </button>
        <button type="button" className="fa-glass fa-btn" onClick={() => logo.current?.assemble()}>
          <svg viewBox="0 0 24 24" aria-hidden><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" /><line x1="12" y1="22" x2="12" y2="15.5" /><polyline points="22 8.5 12 15.5 2 8.5" /></svg>
          Sintetizar Núcleo 3D
        </button>
      </div>
    </div>
  );
}
