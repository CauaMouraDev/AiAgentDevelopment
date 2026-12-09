"use client";

import { useRef, useState } from "react";
import { MonixingLogo, type MonixingLogoHandle } from "./MonixingLogo";

const STATUS = {
  assembling: "Materializando moeda em cubos holográficos...",
  spinning: "Crescimento ativo • Giro sincronizado",
  idle: "Clique na moeda ou na engrenagem para girar",
} as const;

/**
 * Vitrine do logo interativo, com todas as animações do desenho original:
 * materializa em cubinhos ao aparecer, gira sozinho uma vez (moeda 2 voltas, engrenagem 3,
 * tudo fica verde e o gráfico de alta sobe), gira de novo a cada clique e remonta pelo botão.
 */
export function LogoShowcase() {
  const logo = useRef<MonixingLogoHandle>(null);
  const [status, setStatus] = useState<keyof typeof STATUS>("idle");
  return (
    <div className="logo-show">
      <div className={`logo-show-status is-${status}`} aria-live="polite">
        <span className="logo-show-dot" aria-hidden />
        {STATUS[status]}
      </div>
      <MonixingLogo ref={logo} size={420} variant="full" intro autoSpin clickToSpin onStatus={setStatus}
        className="logo-show-canvas" label="Logo Monixing: engrenagem metálica e moeda holográfica. Clique para girar." />
      <div className="logo-show-word">MONIXING</div>
      <div className="logo-show-tag">Fix your pocket!</div>
      <div className="logo-show-btns">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => logo.current?.spin()}>Girar moeda e engrenagem</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => logo.current?.assemble()}>Montar em cubinhos</button>
      </div>
    </div>
  );
}
