"use client";

import { useEffect, useRef } from "react";

type Ctx = CanvasRenderingContext2D;
type Scene = { init?: (W: number, H: number) => void; draw: (ctx: Ctx, W: number, H: number, t: number, dt: number) => void };

const motionOff = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Laço de animação em canvas: respeita DPR, pausa fora da tela, em aba oculta e com animações desligadas. */
function useScene(make: () => Scene) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const scene = make();
    let W = 0, H = 0, raf = 0, visible = true, last = 0, t = 0;
    const resize = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene.init?.(W, H);
      scene.draw(ctx, W, H, t, 0);
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || motionOff()) { last = 0; return; }
      const dt = last ? Math.min(64, now - last) : 16;
      last = now; t += dt;
      scene.draw(ctx, W, H, t, dt);
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    const ro = new ResizeObserver(resize);
    const onVis = () => { visible = !document.hidden; };
    io.observe(cv); ro.observe(cv); document.addEventListener("visibilitychange", onVis);
    resize();
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, [make]);
  return ref;
}

// ───────────────────────── Curva de juros que respira ─────────────────────────

const TENORS = ["1M", "3M", "6M", "1A", "2A", "3A", "5A", "10A"];
const T = [1 / 12, 0.25, 0.5, 1, 2, 3, 5, 10];
// Formatos clássicos da curva: normal, invertida, corcova e plana (Nelson-Siegel simplificado)
const SHAPES = [
  [12.6, -1.8, 1.2], [14.2, 1.6, -0.8], [13.2, -0.6, 3.4], [13.4, 0.2, 0.4],
];
const ns = (b0: number, b1: number, b2: number, t: number, lam = 1.4) => {
  const x = t / lam, f = (1 - Math.exp(-x)) / x;
  return b0 + b1 * f + b2 * (f - Math.exp(-x));
};

function curveScene(): Scene {
  return {
    draw(ctx, W, H, t) {
      ctx.clearRect(0, 0, W, H);
      const cycle = 9000, k = (t / cycle) % SHAPES.length, i = Math.floor(k), f = k - i;
      const e = f < 0.6 ? 0 : (1 - Math.cos(((f - 0.6) / 0.4) * Math.PI)) / 2; // segura, depois transita
      const a = SHAPES[i], b = SHAPES[(i + 1) % SHAPES.length];
      const p = a.map((v, j) => v + (b[j] - v) * e) as [number, number, number];
      const left = W * (W > 760 ? 0.55 : 0.08), right = W - 24, top = H * 0.16, bot = H * 0.82;
      const ys = T.map((tt) => ns(p[0], p[1], p[2], tt));
      const lo = 9, hi = 17;
      const x = (j: number) => left + (Math.log(T[j] * 12 + 1) / Math.log(121)) * (right - left);
      const y = (v: number) => bot - ((v - lo) / (hi - lo)) * (bot - top);
      // grade
      ctx.strokeStyle = "rgba(125, 211, 252, 0.08)"; ctx.lineWidth = 1;
      for (let v = 10; v <= 16; v += 2) { ctx.beginPath(); ctx.moveTo(left, y(v)); ctx.lineTo(right, y(v)); ctx.stroke(); }
      T.forEach((_, j) => { ctx.beginPath(); ctx.moveTo(x(j), top); ctx.lineTo(x(j), bot); ctx.stroke(); });
      // área e linha
      const path = new Path2D();
      ys.forEach((v, j) => { const px = x(j), py = y(v); if (j) { const mx = (x(j - 1) + px) / 2; path.bezierCurveTo(mx, y(ys[j - 1]), mx, py, px, py); } else path.moveTo(px, py); });
      const area = new Path2D(path); area.lineTo(x(T.length - 1), bot); area.lineTo(x(0), bot); area.closePath();
      const g = ctx.createLinearGradient(0, top, 0, bot);
      g.addColorStop(0, "rgba(56, 189, 248, 0.22)"); g.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = g; ctx.fill(area);
      ctx.save(); ctx.shadowColor = "rgba(56, 189, 248, 0.9)"; ctx.shadowBlur = 12;
      ctx.strokeStyle = "rgba(125, 211, 252, 0.95)"; ctx.lineWidth = 2; ctx.stroke(path); ctx.restore();
      // vértices com pulso em onda e rótulos
      ctx.font = "10px 'JetBrains Mono', monospace"; ctx.textAlign = "center";
      ys.forEach((v, j) => {
        const pulse = 0.5 + 0.5 * Math.sin(t / 600 - j * 0.7);
        ctx.fillStyle = `rgba(125, 249, 255, ${0.5 + 0.5 * pulse})`;
        ctx.beginPath(); ctx.arc(x(j), y(v), 2.5 + pulse * 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(159, 176, 201, 0.75)";
        ctx.fillText(TENORS[j], x(j), bot + 16);
        if (W > 560) ctx.fillText(v.toFixed(2), x(j), y(v) - 10);
      });
      // varredura vertical
      const sx = left + (((t / 18) % (right - left + 120)) - 60);
      const sg = ctx.createLinearGradient(sx - 60, 0, sx, 0);
      sg.addColorStop(0, "rgba(56,189,248,0)"); sg.addColorStop(1, "rgba(56,189,248,0.1)");
      ctx.fillStyle = sg; ctx.fillRect(sx - 60, top, 60, bot - top);
      ctx.textAlign = "right"; ctx.fillStyle = "rgba(125, 211, 252, 0.55)";
      ctx.fillText(["CURVA NORMAL", "CURVA INVERTIDA", "CURVA COM CORCOVA", "CURVA PLANA"][e > 0.5 ? (i + 1) % 4 : i], right, top - 8);
    },
  };
}

// ───────────────────────── Fluxo de dados do terminal ─────────────────────────

const WORDS = ["P/L", "ROE", "DY", "EBITDA", "VPA", "LPA", "P/VP", "IPCA", "CDI", "SELIC", "DURATION", "SHARPE", "BETA", "VaR", "ROIC", "CAP RATE", "SPREAD", "YIELD"];

function rainScene(): Scene {
  type Drop = { x: number; y: number; v: number; txt: string; up: boolean; a: number };
  let drops: Drop[] = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const make = (W: number, H: number, y?: number): Drop => {
    const word = rnd() < 0.35;
    const val = (rnd() * (rnd() < 0.5 ? 30 : 3)).toFixed(2).replace(".", ",");
    return { x: W * (W > 760 ? 0.6 : 0) + rnd() * W * (W > 760 ? 0.38 : 1), y: y ?? -20 - rnd() * H, v: 0.012 + rnd() * 0.03,
      txt: word ? `${WORDS[(rnd() * WORDS.length) | 0]} ${val}` : `${rnd() < 0.5 ? "▲" : "▼"} ${val}%`, up: rnd() < 0.55, a: 0.25 + rnd() * 0.55 };
  };
  return {
    init(W, H) { const n = Math.round((W * H) / (W > 760 ? 14000 : 9000)); drops = Array.from({ length: Math.min(90, n) }, () => make(W, H, rnd() * H)); },
    draw(ctx, W, H, t, dt) {
      ctx.clearRect(0, 0, W, H);
      ctx.font = "11px 'JetBrains Mono', monospace"; ctx.textAlign = "left";
      for (let k = 0; k < drops.length; k++) {
        const d = drops[k];
        d.y += d.v * dt;
        if (d.y > H + 20) { drops[k] = make(W, H); continue; }
        const fade = Math.min(1, d.y / (H * 0.2)) * Math.min(1, (H - d.y) / (H * 0.25));
        const isWord = !d.txt.startsWith("▲") && !d.txt.startsWith("▼");
        const col = isWord ? "125, 211, 252" : d.txt.startsWith("▲") ? "16, 217, 138" : "255, 107, 107";
        ctx.fillStyle = `rgba(${col}, ${Math.max(0, d.a * fade)})`;
        ctx.fillText(d.txt, d.x, d.y);
        // rastro
        ctx.fillStyle = `rgba(${col}, ${Math.max(0, d.a * fade * 0.25)})`;
        ctx.fillRect(d.x, d.y - 24, 1, 16);
      }
      // linhas de "sinal" horizontais que cruzam de vez em quando
      const sy = (t / 9) % (H + 200) - 100;
      const g = ctx.createLinearGradient(0, sy - 30, 0, sy);
      g.addColorStop(0, "rgba(56,189,248,0)"); g.addColorStop(1, "rgba(56,189,248,0.08)");
      ctx.fillStyle = g; ctx.fillRect(0, sy - 30, W, 30);
    },
  };
}

const SCENES = { curve: curveScene, rain: rainScene };

/** Cena decorativa de fundo para o topo das páginas. Dados fictícios. */
export function PageFx({ variant }: { variant: keyof typeof SCENES }) {
  const ref = useScene(SCENES[variant]);
  return <canvas ref={ref} className={`pagefx pagefx-${variant}`} aria-hidden />;
}
