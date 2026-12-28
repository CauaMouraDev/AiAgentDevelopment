"use client";

import { useEffect, useRef, useState } from "react";
import { CinemaLoop } from "@/components/home/CinemaLoop";

const calm = () =>
  document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Cena da carteira com a moeda clicável. O clique acelera o ciclo até o quadro inicial e emenda no vídeo das moedas,
 * que começa e termina exatamente nesse quadro; por isso não há corte visível na ida nem na volta.
 */
export function WalletCinema({ label }: { label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const burst = useRef<HTMLVideoElement>(null);
  const raf = useRef(0);
  const [load, setLoad] = useState(false);
  const [stage, setStage] = useState<"idle" | "armed" | "pour">("idle");

  const loopVideo = () => box.current?.querySelector<HTMLVideoElement>(".pc-video:not(.pc-burst)") ?? null;

  // Adianta o download só depois que o ciclo já está tocando, e não em conexão com economia de dados
  useEffect(() => {
    const v = loopVideo();
    if (!v) return;
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    let id: ReturnType<typeof setTimeout>;
    const later = () => { if (!saver) id = setTimeout(() => setLoad(true), 1200); };
    v.addEventListener("playing", later, { once: true });
    return () => { v.removeEventListener("playing", later); clearTimeout(id); cancelAnimationFrame(raf.current); };
  }, []);

  const rest = () => {
    cancelAnimationFrame(raf.current);
    const v = loopVideo();
    if (v) { v.playbackRate = 1; if (!calm()) v.play().catch(() => {}); }
    setStage("idle");
  };

  const start = () => {
    const v = loopVideo(), b = burst.current;
    if (!v || !b || stage !== "idle" || calm()) return;
    setLoad(true);
    setStage("armed");
    v.play().catch(() => {});
    let last = v.currentTime;
    const t0 = performance.now();
    const tick = () => {
      const now = v.currentTime, ready = b.readyState >= 3;
      if (b.error || performance.now() - t0 > 15000) return rest();
      v.playbackRate = ready ? 4 : 1;
      if (ready && (now < last || now >= v.duration - 0.05)) {
        v.pause();
        v.playbackRate = 1;
        v.currentTime = 0;
        b.currentTime = 0;
        b.play().then(() => setStage("pour"), rest);
        return;
      }
      last = now;
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  return (
    <div className="pc" data-scene="carteira-fatias" data-stage={stage} ref={box}>
      <div className="pc-layers" aria-hidden="true">
        <CinemaLoop name="carteira-fatias" label={label} className="pc-video" />
        <video ref={burst} className="pc-video pc-burst" muted playsInline preload="auto" width={1280} height={720} onEnded={rest}>
          {load && <source src="/media/carteira-moedas.webm" type="video/webm" />}
          {load && <source src="/media/carteira-moedas.mp4" type="video/mp4" />}
        </video>
      </div>
      <button
        type="button"
        className="pc-coin"
        onClick={start}
        onPointerEnter={() => setLoad(true)}
        onFocus={() => setLoad(true)}
        aria-disabled={stage !== "idle"}
        aria-label="Moeda de real: encher a carteira de moedas"
        title="Clique na moeda"
      />
    </div>
  );
}
