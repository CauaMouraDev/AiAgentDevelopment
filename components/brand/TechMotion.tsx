"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const BOOT = ".wg, .heatmap, .pocket, .method, .stat";
// Só o título decodifica: dado que a pessoa lê não se mexe por estilo.
const DECODE = ".hero-decode";
// Títulos, textos de abertura e cartões das seções que entram deslizando ao rolar
const REVEAL = "main section > .container > :is(.eyebrow, h2, .lead-sm, .section-row), main .cine-card, main .card-link";
const TICK = ".tape-v, .w-big, .gauge-value, .movers li span, .crypto-list .num span, .tesouro-list strong, .pocket-rows .pr-v";
const GLYPHS = "0123456789";

function scramble(ch: string, p: number) {
  if (ch >= "0" && ch <= "9") return GLYPHS.charAt((Math.random() * 10) | 0);
  if (p < 0.6 && /[a-z]/.test(ch)) return String.fromCharCode(97 + ((Math.random() * 26) | 0));
  if (p < 0.6 && /[A-Z]/.test(ch)) return String.fromCharCode(65 + ((Math.random() * 26) | 0));
  return ch;
}

const motionOff = () =>
  document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Embaralha os dígitos de um texto por alguns quadros até fixar o valor real, como um painel de cotação. */
function decode(el: HTMLElement) {
  const nodes: Array<{ n: Text; final: string; last: string; done?: boolean }> = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode as Text;
    if (/[0-9A-Za-z]/.test(n.data)) nodes.push({ n, final: n.data, last: n.data });
  }
  if (!nodes.length) return;
  el.dataset.decoding = "1";
  const start = performance.now();
  const dur = 650;
  const frame = (now: number) => {
    const p = Math.max(0, Math.min(1, (now - start) / dur));
    for (const item of nodes) {
      const { n, final } = item;
      // Se o React trocou o texto no meio (dado novo), para de mexer nesse nó.
      if (item.done || !n.isConnected || n.data !== item.last) { item.done = true; continue; }
      const fixed = Math.floor(final.length * p);
      let out = final.slice(0, fixed);
      for (let k = fixed; k < final.length; k++) out += scramble(final.charAt(k), p);
      n.data = item.last = p === 1 ? final : out;
    }
    if (p < 1) requestAnimationFrame(frame);
    else window.setTimeout(() => delete el.dataset.decoding, 80);
  };
  requestAnimationFrame(frame);
}

/**
 * Movimento técnico da Monixing:
 * - painéis desenham gráficos e barras uma vez, ao entrar na tela;
 * - o título do hero é decodificado uma vez (dados nunca se mexem por estilo);
 * - quando a atualização automática traz um valor novo, ele pisca em verde ou vermelho
 *   (só cor: continua valendo com movimento reduzido) e o LED do painel pisca.
 * Tudo desligado com "reduzir movimento" ou com o botão de pausa da faixa.
 */
export function TechMotion() {
  const pathname = usePathname();

  useEffect(() => {
    if (motionOff()) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          el.classList.add("boot");
          el.querySelectorAll<HTMLElement>(DECODE).forEach(decode);
          if (el.matches(DECODE)) decode(el);
          io.unobserve(el);
        }
      },
      { rootMargin: "0px 0px -6% 0px" },
    );
    document.querySelectorAll<HTMLElement>(`main :is(${BOOT}), main .hero-decode`).forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname]);

  // Entrada das seções ao rolar: só o que ainda está abaixo da tela ganha o efeito (nada visível pisca)
  useEffect(() => {
    if (motionOff()) return;
    const els = [...document.querySelectorAll<HTMLElement>(REVEAL)].filter((el) => el.getBoundingClientRect().top > innerHeight * 0.92);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("rv-in");
        io.unobserve(e.target);
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach((el) => {
      const sib = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
      el.style.setProperty("--rv-d", `${Math.min(sib, 3) * 70}ms`);
      el.classList.add("rv");
      io.observe(el);
    });
    return () => { io.disconnect(); els.forEach((el) => el.classList.remove("rv", "rv-in")); };
  }, [pathname]);

  useEffect(() => {
    const toNum = (s: string) => Number(s.replace(/[^\d,-]/g, "").replace(",", "."));
    const mo = new MutationObserver((muts) => {
      if (document.documentElement.dataset.motion === "off") return;
      for (const m of muts) {
        if (m.type !== "characterData") continue;
        const el = m.target.parentElement?.closest<HTMLElement>(TICK);
        if (!el || m.target.parentElement?.closest("[data-decoding]")) continue;
        const before = toNum(m.oldValue ?? "");
        const after = toNum((m.target as Text).data);
        if (!Number.isFinite(before) || !Number.isFinite(after) || before === after) continue;
        el.classList.remove("tick-up", "tick-down");
        void el.offsetWidth;
        el.classList.add(after > before ? "tick-up" : "tick-down");
        const panel = el.closest<HTMLElement>(".wg");
        panel?.classList.remove("live-ping");
        void panel?.offsetWidth;
        panel?.classList.add("live-ping");
        window.setTimeout(() => {
          el.classList.remove("tick-up", "tick-down");
          panel?.classList.remove("live-ping");
        }, 1200);
      }
    });
    // Só observa depois da primeira decodificação, para não confundir animação com dado novo.
    const t = window.setTimeout(() => mo.observe(document.body, { subtree: true, characterData: true, characterDataOldValue: true }), 1500);
    return () => {
      window.clearTimeout(t);
      mo.disconnect();
    };
  }, []);

  return null;
}
