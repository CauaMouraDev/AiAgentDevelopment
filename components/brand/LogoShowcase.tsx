"use client";

import { useRef, useState } from "react";
import { MonixingLogo, type MonixingLogoHandle } from "./MonixingLogo";

const STATUS = {
  assembling: "Materializando moeda em cubos holográficos...",
  spinning: "Crescimento ativo • Giro sincronizado",
  idle: "Passe o mouse ou toque no logo para animar",
} as const;

/**
 * Vitrine do logo interativo, com todas as animações do desenho original:
 * materializa em cubinhos ao aparecer, gira sozinho uma vez (moeda 2 voltas, engrenagem 3,
 * tudo fica verde e o gráfico de alta sobe). Depois, a cada passada do mouse (ou toque),
 * alterna entre as duas animações: girar, montar em cubinhos, girar...
 */
export function LogoShowcase() {
  const logo = useRef<MonixingLogoHandle>(null);
  const [status, setStatus] = useState<keyof typeof STATUS>("idle");
  // Ocupado até a introdução (montar + girar) terminar, para não atropelar a abertura.
  const introDone = useRef(false);
  const busy = useRef(true);
  const nextAssemble = useRef(false);
  const play = () => {
    if (busy.current) return;
    if (nextAssemble.current) logo.current?.assemble();
    else logo.current?.spin();
    nextAssemble.current = !nextAssemble.current;
  };
  const onStatus = (s: keyof typeof STATUS) => {
    if (s !== "idle") introDone.current = true;
    busy.current = s !== "idle" || !introDone.current;
    setStatus(s);
  };
  return (
    <div className="logo-show">
      <div className={`logo-show-status is-${status}`} aria-live="polite">
        <span className="logo-show-dot" aria-hidden />
        {STATUS[status]}
      </div>
      <div className="logo-show-hit" onPointerEnter={(e) => e.pointerType === "mouse" && play()} onClick={play}>
        <MonixingLogo ref={logo} size={420} variant="full" intro autoSpin onStatus={onStatus}
          className="logo-show-canvas" label="Logo Monixing: engrenagem metálica e moeda holográfica, animada ao passar o mouse." />
      </div>
      <div className="logo-show-word">MONIXING</div>
      <div className="logo-show-tag">Fix your pocket!</div>
    </div>
  );
}
