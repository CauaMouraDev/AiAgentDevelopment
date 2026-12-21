"use client";

import { useEffect, useRef, useState } from "react";

const calm = () =>
  document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Vídeo decorativo em loop (renderizado em 3D). Só carrega e toca quando entra na tela, pausa fora dela
 * e fica na imagem estática com as animações desligadas ou "reduzir movimento" ativo.
 */
export function CinemaLoop({ name, label }: { name: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [load, setLoad] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    let inView = false;
    const sync = () => {
      if (inView && !calm()) {
        setLoad(true);
        v.play().catch(() => {});
      } else v.pause();
    };
    const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); }, { rootMargin: "200px" });
    io.observe(v);
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);

  return (
    <video
      ref={ref}
      className="cine-video"
      poster={`/media/${name}.jpg`}
      muted
      loop
      playsInline
      preload="none"
      aria-label={label}
      width={1280}
      height={720}
    >
      {load && <source src={`/media/${name}.webm`} type="video/webm" />}
      {load && <source src={`/media/${name}.mp4`} type="video/mp4" />}
    </video>
  );
}
