"use client";

import { useEffect, useMemo, useRef } from "react";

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

// ───────────────────────── Curva de juros real do Tesouro ─────────────────────────

export type FxCurve = { label: string; pts: Array<{ year: string; t: number; v: number }> };
export type FxData = { curves?: FxCurve[]; ticks?: Array<{ txt: string; dir: "up" | "down" | "flat" }>; asOf?: string };

/** Curvas reais (Prefixado e IPCA+) do Tesouro Direto, alternando com fade. Sem dados, só a forma, sem números. */
function curveScene(data?: FxData): Scene {
  const curves = (data?.curves ?? []).filter((c) => c.pts.length >= 3);
  const fallback: FxCurve = { label: "", pts: [0.5, 1, 2, 3, 5, 7, 10].map((t, i) => ({ year: "", t, v: 12 + Math.log(1 + t) * 0.6 + (i % 2 ? 0.05 : 0) })) };
  const list = curves.length ? curves : [fallback];
  const real = curves.length > 0;
  return {
    draw(ctx, W, H, t) {
      ctx.clearRect(0, 0, W, H);
      const cycle = 9000, k = (t / cycle) % list.length, i = Math.floor(k), f = k - i;
      const fade = f < 0.85 ? 1 : 1 - (f - 0.85) / 0.15; // some no fim do ciclo
      const appear = f < 0.12 ? f / 0.12 : 1;
      const c = list[i];
      const left = W * (W > 760 ? 0.55 : 0.08), right = W - 28, top = H * 0.18, bot = H * 0.8;
      const ts = c.pts.map((p) => p.t), vs = c.pts.map((p) => p.v);
      const t0 = Math.min(...ts), t1 = Math.max(...ts), lo = Math.min(...vs) - 0.6, hi = Math.max(...vs) + 0.6;
      const x = (tt: number) => left + (Math.log(tt - t0 + 1) / Math.log(t1 - t0 + 1)) * (right - left);
      const y = (v: number) => bot - ((v - lo) / (hi - lo)) * (bot - top);
      ctx.globalAlpha = Math.max(0, Math.min(fade, appear));
      ctx.strokeStyle = "rgba(125, 211, 252, 0.08)"; ctx.lineWidth = 1;
      for (let g = 0; g <= 4; g++) { const yy = top + (g / 4) * (bot - top); ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(right, yy); ctx.stroke(); }
      c.pts.forEach((p) => { ctx.beginPath(); ctx.moveTo(x(p.t), top); ctx.lineTo(x(p.t), bot); ctx.stroke(); });
      const path = new Path2D();
      c.pts.forEach((p, j) => { const px = x(p.t), py = y(p.v); if (j) { const q = c.pts[j - 1], mx = (x(q.t) + px) / 2; path.bezierCurveTo(mx, y(q.v), mx, py, px, py); } else path.moveTo(px, py); });
      const area = new Path2D(path); area.lineTo(x(t1), bot); area.lineTo(x(t0), bot); area.closePath();
      const g = ctx.createLinearGradient(0, top, 0, bot);
      g.addColorStop(0, "rgba(56, 189, 248, 0.22)"); g.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = g; ctx.fill(area);
      ctx.save(); ctx.shadowColor = "rgba(56, 189, 248, 0.9)"; ctx.shadowBlur = 12;
      ctx.strokeStyle = "rgba(125, 211, 252, 0.95)"; ctx.lineWidth = 2; ctx.stroke(path); ctx.restore();
      ctx.font = "10px 'JetBrains Mono', monospace"; ctx.textAlign = "center";
      const step = W > 900 ? 1 : 2;
      c.pts.forEach((p, j) => {
        const pulse = 0.5 + 0.5 * Math.sin(t / 600 - j * 0.7);
        ctx.fillStyle = `rgba(125, 249, 255, ${0.5 + 0.5 * pulse})`;
        ctx.beginPath(); ctx.arc(x(p.t), y(p.v), 2.5 + pulse * 1.5, 0, Math.PI * 2); ctx.fill();
        if (!real || j % step) return;
        ctx.fillStyle = "rgba(159, 176, 201, 0.75)";
        ctx.fillText(p.year, x(p.t), bot + 16);
        if (W > 560) ctx.fillText(p.v.toFixed(2).replace(".", ","), x(p.t), y(p.v) - 10);
      });
      const sx = left + (((t / 18) % (right - left + 120)) - 60);
      const sg = ctx.createLinearGradient(sx - 60, 0, sx, 0);
      sg.addColorStop(0, "rgba(56,189,248,0)"); sg.addColorStop(1, "rgba(56,189,248,0.1)");
      ctx.fillStyle = sg; ctx.fillRect(sx - 60, top, 60, bot - top);
      if (real) {
        ctx.textAlign = "right"; ctx.fillStyle = "rgba(125, 211, 252, 0.6)";
        ctx.fillText(`${c.label}${data?.asOf ? ` · ${data.asOf}` : ""}`, right, top - 10);
      }
      ctx.globalAlpha = 1;
    },
  };
}

// ───────────────────────── Fluxo de dados do terminal ─────────────────────────

const WORDS = ["P/L", "ROE", "DY", "EBITDA", "VPA", "LPA", "P/VP", "IPCA", "CDI", "SELIC", "DURATION", "SHARPE", "BETA", "VaR", "ROIC", "CAP RATE", "SPREAD", "YIELD"];

/** Chuva de dados: com dados reais (indicadores e ações da B3), mostra os valores; sem eles, só os nomes dos indicadores. */
function rainScene(data?: FxData): Scene {
  const ticks = data?.ticks ?? [];
  type Drop = { x: number; y: number; v: number; txt: string; up: boolean; a: number };
  let drops: Drop[] = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const make = (W: number, H: number, y?: number): Drop => {
    const tk = ticks.length ? ticks[(rnd() * ticks.length) | 0] : null;
    const txt = tk ? `${tk.dir === "up" ? "▲ " : tk.dir === "down" ? "▼ " : ""}${tk.txt}` : WORDS[(rnd() * WORDS.length) | 0];
    return { x: W * (W > 760 ? 0.6 : 0) + rnd() * W * (W > 760 ? 0.38 : 1), y: y ?? -20 - rnd() * H, v: 0.012 + rnd() * 0.03,
      txt, up: tk?.dir === "up", a: 0.25 + rnd() * 0.55 };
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

/** Cena de fundo do topo das páginas. Todo número exibido vem de dado real (Tesouro Direto, Banco Central, B3). */
export function PageFxCanvas({ variant, data }: { variant: keyof typeof SCENES; data?: FxData }) {
  const make = useMemo(() => () => SCENES[variant](data), [variant, data]);
  const ref = useScene(make);
  return <canvas ref={ref} className={`pagefx pagefx-${variant}`} aria-hidden />;
}
