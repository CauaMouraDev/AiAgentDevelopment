"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const motionOff = () =>
  document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Reinicia uma classe de animação no conteúdo e a remove ao terminar (ignora animações dos elementos de dentro). */
function play(main: HTMLElement, cls: string) {
  main.classList.remove("route-enter", "route-leave");
  void main.offsetWidth;
  main.classList.add(cls);
  if (cls === "route-leave") return; // fica esmaecido até a página nova chegar
  const off = (ev: AnimationEvent) => {
    if (ev.target !== main) return;
    main.classList.remove(cls);
    main.removeEventListener("animationend", off);
  };
  main.addEventListener("animationend", off);
}

/**
 * Transição entre páginas, sem travar a tela:
 * no clique em um link interno a página atual esmaece e uma barra de progresso corre no topo;
 * quando a página nova chega, ela entra com um leve deslize. Voltar/avançar também anima a entrada.
 * Respeita "pausar animações" e a preferência do sistema por menos movimento.
 */
export function RouteTransitions() {
  const pathname = usePathname();
  const [loading, setLoading] = useState(false);
  const first = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname === location.pathname) return;
      // Deixa o <Link> do Next fazer a navegação; aqui só a parte visual
      setTimeout(() => {
        const main = document.getElementById("conteudo");
        if (!main || location.pathname === url.pathname) return;
        setLoading(true);
        if (!motionOff()) play(main, "route-leave");
        clearTimeout(timer.current);
        // Se a navegação não acontecer (erro, link cancelado), volta ao normal
        timer.current = setTimeout(() => { setLoading(false); main.classList.remove("route-leave"); }, 10000);
      }, 0);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    clearTimeout(timer.current);
    setLoading(false);
    const main = document.getElementById("conteudo");
    if (!main) return;
    if (motionOff()) main.classList.remove("route-leave");
    else play(main, "route-enter");
  }, [pathname]);

  return <div className={`route-bar${loading ? " is-on" : ""}`} aria-hidden />;
}
