"use client";

import { useEffect, useRef } from "react";

/**
 * Feixes de luz do hero. Adaptado do componente "Beams Background" (jahed, 21st.dev):
 * cores trocadas pelo azul da Monixing (sem o canal vermelho), pausa fora da tela,
 * quadro único com "reduzir movimento" e vinheta na cor de fundo do site.
 */
export function HeroBeams({ density = 18, speed = 0.6, aberration = 3, opacity = 55 }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let time = 0;
    let frame = 0;
    let visible = true;

    const noise = (x: number, t: number) =>
      (Math.sin(x * 0.01 + t) + Math.sin(x * 0.03 + t * 2) * 0.5 + Math.sin(x * 0.1 + t * 4) * 0.25) / 1.75;

    const resize = () => {
      width = box.offsetWidth;
      height = box.offsetHeight;
      canvas.width = width;
      canvas.height = height;
    };

    const beam = (x: number, t: number, color: string, widthMod: number) => {
      const n = noise(x, t * 0.5);
      const h = height * (0.55 + n * 0.35);
      const w = (width / density) * widthMod;
      const g = ctx.createLinearGradient(x, height, x, height - h);
      g.addColorStop(0, color);
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, height);
      ctx.lineTo(x + w / 2, height);
      ctx.lineTo(x + w, height - h);
      ctx.lineTo(x - w, height - h);
      ctx.fill();
    };

    const paint = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "screen";
      const step = width / density;
      const a = opacity / 100;
      for (let i = 0; i <= density; i++) {
        const x = i * step;
        // azul da marca (deslocado à esquerda), ciano (à direita) e núcleo quase branco
        beam(x - aberration, time + i * 0.1, `rgba(43, 140, 240, ${a * (0.5 + 0.5 * Math.cos(i * 0.5 + time)) * 0.55})`, 1.5);
        beam(x + aberration, time + i * 0.12 + 10, `rgba(105, 193, 255, ${a * (0.5 + 0.5 * Math.sin(i * 0.6 + time * 1.1)) * 0.45})`, 1.5);
        beam(x, time + i * 0.1 + 5, `rgba(215, 236, 255, ${a * (0.6 + 0.4 * Math.sin(i * 0.3 - time)) * 0.25})`, 0.8);
      }
    };

    const loop = () => {
      if (visible && document.documentElement.dataset.motion !== "off") {
        time += 0.01 * speed;
        paint();
      }
      frame = requestAnimationFrame(loop);
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (reduced) paint();
    });
    ro.observe(box);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(box);
    if (reduced) paint();
    else loop();

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
    };
  }, [density, speed, aberration, opacity]);

  return (
    <div ref={boxRef} className="beams" aria-hidden>
      <canvas ref={canvasRef} />
      <div className="beams-scan" />
      <div className="beams-vignette" />
    </div>
  );
}
