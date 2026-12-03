"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const REVEAL = "main .section h2, main .card, main .stat, main .news-card, main .pocket, main .cta";

/**
 * Movimento da marca: elementos entram suavemente ao rolar a página e os cartões
 * ganham um brilho que segue o cursor. Desligado com "reduzir movimento".
 */
export function Motion() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>(REVEAL)).filter((el) => !el.classList.contains("rv-in"));
    const vh = window.innerHeight;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("rv-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    let stagger = 0;
    for (const el of els) {
      if (el.getBoundingClientRect().top < vh) continue; // já visível: não esconde
      el.classList.add("rv");
      el.style.setProperty("--rv-delay", `${(stagger++ % 4) * 70}ms`);
      io.observe(el);
    }
    return () => io.disconnect();
  }, [pathname]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>(".card, .stat, .pocket");
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => document.removeEventListener("pointermove", onMove);
  }, []);

  return null;
}
