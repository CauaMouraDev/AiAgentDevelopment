"use client";

import { useEffect } from "react";

const SEL = ".card-link > .card";
const MAX = 4; // graus

/**
 * Inclinação 3D leve nos cartões clicáveis, seguindo o ponteiro, com um reflexo holográfico.
 * Só em dispositivos com mouse; desliga com animações pausadas ou "reduzir movimento".
 */
export function Tilt() {
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const off = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let el: HTMLElement | null = null, raf = 0, px = 0, py = 0;
    const apply = () => {
      raf = 0;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (px - r.left) / r.width - 0.5, y = (py - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateX(${(-y * MAX).toFixed(2)}deg) rotateY(${(x * MAX).toFixed(2)}deg) translateZ(0)`;
      el.style.setProperty("--sheen", `${((x + 0.5) * 100).toFixed(1)}%`);
    };
    const reset = (t: HTMLElement) => { t.style.transform = ""; t.style.removeProperty("--sheen"); t.classList.remove("is-tilt"); };
    const move = (e: PointerEvent) => {
      const t = (e.target as Element | null)?.closest?.(SEL) as HTMLElement | null;
      if (t !== el) { if (el) reset(el); el = t; if (el && !off()) el.classList.add("is-tilt"); }
      if (!el || off()) return;
      px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const leave = () => { if (el) reset(el); el = null; };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    return () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerleave", leave); window.removeEventListener("blur", leave); cancelAnimationFrame(raf); };
  }, []);
  return null;
}
