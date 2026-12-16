"use client";

import { useEffect, useMemo, useRef } from "react";

type Ctx = CanvasRenderingContext2D;
type Scene = { init?: (W: number, H: number) => void; draw: (ctx: Ctx, W: number, H: number, t: number, dt: number) => void };

/** Posição do ponteiro (−0,5 a 0,5) para a paralaxe das cenas 3D, suavizada a cada quadro. */
const PTR = { x: 0, y: 0, tx: 0, ty: 0 };
const motionOff = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Laço de animação em canvas: respeita DPR, pausa fora da tela, em aba oculta e com animações desligadas. */
function useScene(make: () => Scene) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const scene = make();
    let W = 0, H = 0, raf = 0, visible = true, last = 0, t = 0, still = false;
    const resize = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene.init?.(W, H);
      scene.draw(ctx, W, H, motionOff() ? -1 : t, 0);
      still = motionOff();
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (motionOff()) { if (!still && W) { scene.draw(ctx, W, H, -1, 0); still = true; } last = 0; return; }
      still = false;
      if (!visible) { last = 0; return; }
      const dt = last ? Math.min(64, now - last) : 16;
      last = now; t += dt;
      scene.draw(ctx, W, H, t, dt);
    };
    const onPtr = (e: PointerEvent) => { PTR.tx = e.clientX / window.innerWidth - 0.5; PTR.ty = e.clientY / window.innerHeight - 0.5; };
    window.addEventListener("pointermove", onPtr, { passive: true });
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    const ro = new ResizeObserver(resize);
    const onVis = () => { visible = !document.hidden; };
    io.observe(cv); ro.observe(cv); document.addEventListener("visibilitychange", onVis);
    resize();
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pointermove", onPtr); };
  }, [make]);
  return ref;
}

// ───────────────────────── Curva de juros real do Tesouro ─────────────────────────

export type FxCurve = { label: string; pts: Array<{ year: string; t: number; v: number }> };
export type FxData = {
  curves?: FxCurve[]; ticks?: Array<{ txt: string; dir: "up" | "down" | "flat" }>; asOf?: string;
  candles?: FxCandle[]; months?: FxMonth[]; points?: FxPoint[]; cdi?: number | null; bars?: FxBar[];
};

/** Curvas reais (Prefixado e IPCA+) do Tesouro Direto, alternando com fade. Sem dados, só a forma, sem números. */
function curveScene(data?: FxData): Scene {
  const curves = (data?.curves ?? []).filter((c) => c.pts.length >= 3);
  const fallback: FxCurve = { label: "", pts: [0.5, 1, 2, 3, 5, 7, 10].map((t, i) => ({ year: "", t, v: 12 + Math.log(1 + t) * 0.6 + (i % 2 ? 0.05 : 0) })) };
  const list = curves.length ? curves : [fallback];
  const real = curves.length > 0;
  return {
    draw(ctx, W, H, t) {
      ctx.clearRect(0, 0, W, H);
      const cycle = 9000, k = t < 0 ? 0.5 : (t / cycle) % list.length, i = Math.floor(k), f = k - i;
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
      ctx.strokeStyle = "rgba(125, 211, 252, 0.95)"; ctx.lineWidth = 1.6; ctx.stroke(path);
      ctx.font = "10px 'JetBrains Mono', monospace"; ctx.textAlign = "center";
      const step = W > 900 ? 1 : 2;
      c.pts.forEach((p, j) => {
        const pulse = t < 0 ? 0.5 : 0.5 + 0.5 * Math.sin(t / 600 - j * 0.7);
        ctx.fillStyle = `rgba(125, 249, 255, ${0.5 + 0.5 * pulse})`;
        ctx.beginPath(); ctx.arc(x(p.t), y(p.v), 2.5 + pulse * 1.5, 0, Math.PI * 2); ctx.fill();
        if (!real || j % step) return;
        ctx.fillStyle = "rgba(159, 176, 201, 0.75)";
        ctx.fillText(p.year, x(p.t), bot + 16);
        if (W > 560) ctx.fillText(p.v.toFixed(2).replace(".", ","), x(p.t), y(p.v) - 10);
      });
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

// ───────────────────────── Cenas de mercado (dados reais) ─────────────────────────

const MONO = "10px 'JetBrains Mono', monospace";
const C = { grid: "rgba(125, 211, 252, 0.07)", text: "rgba(159, 176, 201, 0.78)", acc: "125, 211, 252", good: "16, 217, 138", bad: "255, 107, 107", amber: "245, 158, 11" };
const nf = (v: number, d = 0) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
/** Área do gráfico: à direita em telas largas (o texto da página fica à esquerda), inteira no celular. */
const box = (W: number, H: number) => ({ left: W > 760 ? W * 0.5 : 14, right: W - (W > 760 ? 30 : 14), top: H * 0.2, bot: H * 0.82 });
/** Fases de um ciclo: monta (0–a), lê com cursor (a–b), some (b–1). t < 0 = imagem parada e completa. */
function phase(t: number, cycle: number, a: number, b: number) {
  if (t < 0) return { build: 1, scan: -1, alpha: 1 };
  const p = (t % cycle) / cycle;
  return { build: ease(p / a), scan: p >= a && p < b ? (p - a) / (b - a) : -1, alpha: p < b ? Math.min(1, p / 0.04) : 1 - (p - b) / (1 - b) };
}
function header(ctx: Ctx, txt: string, right: number, top: number) {
  ctx.font = MONO; ctx.textAlign = "right"; ctx.fillStyle = `rgba(${C.acc}, 0.62)`; ctx.fillText(txt, right, top - 14);
}
let NO_TEXT = false;
function readout(ctx: Ctx, x: number, y: number, lines: string[], left: number, right: number, top = 28) {
  if (NO_TEXT) return;
  ctx.font = MONO;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 14, h = lines.length * 14 + 8;
  const bx = Math.min(Math.max(x + 10, left), right - w);
  const by = y - h - 10 < top ? y + 14 : y - h - 10; // não cobre o título da cena
  ctx.fillStyle = "rgba(6, 12, 24, 0.82)"; ctx.fillRect(bx, by, w, h);
  ctx.strokeStyle = `rgba(${C.acc}, 0.35)`; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, w - 1, h - 1);
  ctx.textAlign = "left"; ctx.fillStyle = "rgba(226, 236, 248, 0.92)";
  lines.forEach((l, i) => ctx.fillText(l, bx + 7, by + 16 + i * 14));
}
const dashed = (ctx: Ctx, x0: number, y0: number, x1: number, y1: number, a = 0.3) => {
  ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = `rgba(${C.acc}, ${a})`; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore();
};

export type FxCandle = { t: number; o: number; h: number; l: number; c: number };
export type FxMonth = { month: string; selic: number; ipca: number | null };
export type FxPoint = { sym: string; vol: number; ret: number };

/** Ibovespa: velas diárias montadas pregão a pregão, média de 21 dias e cursor que lê data e fechamento. */
function indexScene(data?: FxData): Scene {
  // Ticks errados da fonte (pavio de -40% num índice) achatariam o gráfico: limita o pavio a 7% do corpo
  const all = (data?.candles ?? []).map((k) => { const lo = Math.min(k.o, k.c), hi = Math.max(k.o, k.c); return { ...k, l: Math.max(k.l, lo * 0.93), h: Math.min(k.h, hi * 1.07) }; });
  return {
    draw(ctx, W, H, t) {
      ctx.clearRect(0, 0, W, H);
      if (all.length < 20) return;
      const ks = all.slice(-(W > 760 ? 160 : 90));
      const { left, right, top, bot } = box(W, H);
      const ph = phase(t, 19000, 0.3, 0.9);
      ctx.globalAlpha = Math.max(0, ph.alpha);
      const lo = Math.min(...ks.map((k) => k.l)), hi = Math.max(...ks.map((k) => k.h)), pad = (hi - lo) * 0.06;
      const y = (v: number) => bot - ((v - lo + pad) / (hi - lo + 2 * pad)) * (bot - top);
      const step = (right - left) / ks.length, bw = Math.max(1, step * 0.62);
      const x = (i: number) => left + step * (i + 0.5);
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      for (let g = 0; g <= 4; g++) { const yy = top + (g / 4) * (bot - top); ctx.beginPath(); ctx.moveTo(left, yy); ctx.lineTo(right, yy); ctx.stroke(); }
      const n = Math.max(1, Math.round(ks.length * ph.build));
      for (let i = 0; i < n; i++) {
        const k = ks[i], up = k.c >= k.o, col = up ? C.good : C.bad;
        ctx.strokeStyle = `rgba(${col}, 0.75)`; ctx.beginPath(); ctx.moveTo(x(i), y(k.h)); ctx.lineTo(x(i), y(k.l)); ctx.stroke();
        const y0 = y(Math.max(k.o, k.c)), y1 = y(Math.min(k.o, k.c));
        ctx.fillStyle = `rgba(${col}, ${up ? 0.35 : 0.7})`; ctx.fillRect(x(i) - bw / 2, y0, bw, Math.max(1, y1 - y0));
      }
      // média móvel de 21 pregões
      const ma = ks.map((_, i) => (i < 20 ? null : ks.slice(i - 20, i + 1).reduce((s, k) => s + k.c, 0) / 21));
      ctx.strokeStyle = `rgba(${C.amber}, 0.8)`; ctx.lineWidth = 1.2; ctx.beginPath();
      let started = false;
      for (let i = 0; i < n; i++) { const m = ma[i]; if (m == null) continue; if (!started) { ctx.moveTo(x(i), y(m)); started = true; } else ctx.lineTo(x(i), y(m)); }
      ctx.stroke();
      const lastK = ks[n - 1];
      ctx.font = MONO; ctx.textAlign = "left";
      ctx.fillStyle = `rgba(${C.acc}, 0.85)`; ctx.fillRect(Math.min(x(n - 1) + 6, right - 4), y(lastK.c) - 0.5, 4, 1);
      ctx.fillStyle = C.text; ctx.fillText(nf(lastK.c), Math.min(x(n - 1) + 12, right - 50), y(lastK.c) + 3);
      const d = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "America/Sao_Paulo" });
      if (ph.scan >= 0) {
        const i = Math.min(ks.length - 1, Math.floor(ph.scan * ks.length)), k = ks[i];
        dashed(ctx, x(i), top, x(i), bot); dashed(ctx, left, y(k.c), right, y(k.c), 0.2);
        const chg = i ? (k.c / ks[i - 1].c - 1) * 100 : 0;
        readout(ctx, x(i), y(k.h), [`${d(k.t)}  ${nf(k.c)} pts`, `dia ${chg >= 0 ? "+" : ""}${nf(chg, 2)}%${ma[i] != null ? `  ·  MM21 ${nf(ma[i]!)}` : ""}`], left, right, top);
      }
      ctx.textAlign = "left"; ctx.fillStyle = C.text;
      ctx.fillText(d(ks[0].t), left, bot + 16); ctx.textAlign = "right"; ctx.fillText(d(ks.at(-1)!.t), right, bot + 16);
      header(ctx, `IBOVESPA · VELAS DIÁRIAS · MM21 · B3 via Yahoo Finance`, right, top);
      ctx.globalAlpha = 1;
    },
  };
}

/** Selic meta × IPCA 12 meses (5 anos, BCB): o juro real aparece como a faixa entre as duas linhas. */
function macroScene(data?: FxData): Scene {
  const ms = data?.months ?? [];
  return {
    draw(ctx, W, H, t) {
      ctx.clearRect(0, 0, W, H);
      if (ms.length < 12) return;
      const { left, right, top, bot } = box(W, H);
      const ph = phase(t, 21000, 0.35, 0.9);
      ctx.globalAlpha = Math.max(0, ph.alpha);
      const hi = Math.ceil(Math.max(...ms.map((m) => Math.max(m.selic, m.ipca ?? 0))) / 5) * 5;
      const lo = Math.min(0, Math.floor(Math.min(...ms.map((m) => m.ipca ?? 0))));
      const x = (i: number) => left + (i / (ms.length - 1)) * (right - left);
      const y = (v: number) => bot - ((v - lo) / (hi - lo)) * (bot - top);
      ctx.font = MONO; ctx.lineWidth = 1;
      for (let v = lo; v <= hi; v += 5) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(left, y(v)); ctx.lineTo(right, y(v)); ctx.stroke(); ctx.fillStyle = C.text; ctx.textAlign = "right"; ctx.fillText(`${v}%`, left - 6, y(v) + 3); }
      const n = Math.max(2, Math.round(ms.length * ph.build));
      // faixa do juro real (Selic acima do IPCA)
      ctx.fillStyle = `rgba(${C.acc}, 0.10)`;
      for (let i = 1; i < n; i++) {
        const a = ms[i - 1], b = ms[i];
        if (a.ipca == null || b.ipca == null) continue;
        ctx.beginPath(); ctx.moveTo(x(i - 1), y(a.selic)); ctx.lineTo(x(i), y(a.selic)); ctx.lineTo(x(i), y(b.ipca)); ctx.lineTo(x(i - 1), y(a.ipca)); ctx.closePath(); ctx.fill();
      }
      // IPCA 12 meses
      ctx.strokeStyle = `rgba(${C.amber}, 0.9)`; ctx.lineWidth = 1.4; ctx.beginPath();
      let first = true;
      for (let i = 0; i < n; i++) { const v = ms[i].ipca; if (v == null) continue; if (first) { ctx.moveTo(x(i), y(v)); first = false; } else ctx.lineTo(x(i), y(v)); }
      ctx.stroke();
      // Selic meta em degraus (decisões do Copom)
      ctx.strokeStyle = `rgba(${C.acc}, 0.95)`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x(0), y(ms[0].selic));
      for (let i = 1; i < n; i++) { ctx.lineTo(x(i), y(ms[i - 1].selic)); ctx.lineTo(x(i), y(ms[i].selic)); }
      ctx.stroke();
      for (let i = 1; i < n; i++) {
        const dv = ms[i].selic - ms[i - 1].selic;
        if (!dv) continue;
        ctx.fillStyle = `rgba(${dv > 0 ? C.bad : C.good}, 0.85)`; ctx.fillRect(x(i) - 1.5, bot + 4, 3, 5);
      }
      const L = ms[n - 1];
      ctx.textAlign = "left";
      ctx.fillStyle = `rgba(${C.acc}, 0.95)`; ctx.fillText(`SELIC ${nf(L.selic, 2)}`, Math.min(x(n - 1) + 6, right - 80), y(L.selic) - 6);
      if (L.ipca != null) { ctx.fillStyle = `rgba(${C.amber}, 0.95)`; ctx.fillText(`IPCA ${nf(L.ipca, 2)}`, Math.min(x(n - 1) + 6, right - 80), y(L.ipca) + 14); }
      const lab = (m: string) => { const [yy, mm] = m.split("-"); return `${mm}/${yy}`; };
      if (ph.scan >= 0) {
        const i = Math.min(ms.length - 1, Math.floor(ph.scan * ms.length)), m = ms[i];
        dashed(ctx, x(i), top, x(i), bot);
        const real = m.ipca != null ? ((1 + m.selic / 100) / (1 + m.ipca / 100) - 1) * 100 : null;
        readout(ctx, x(i), y(m.selic), [`${lab(m.month)}  Selic ${nf(m.selic, 2)}%`, `IPCA 12m ${m.ipca != null ? nf(m.ipca, 2) + "%" : "—"}${real != null ? `  ·  real ${nf(real, 2)}%` : ""}`], left, right, top);
      }
      ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.fillText(lab(ms[0].month), left, bot + 22);
      ctx.textAlign = "right"; ctx.fillText(`${lab(ms.at(-1)!.month)} · marcas: decisões do Copom`, right, bot + 22);
      header(ctx, "SELIC META × IPCA 12 MESES · 5 ANOS · BANCO CENTRAL (SGS)", right, top);
      ctx.globalAlpha = 1;
    },
  };
}

/** Risco × retorno dos ativos do Radar (12 meses): pontos entram por volatilidade e o cursor percorre cada um. */
function scatterScene(data?: FxData): Scene {
  const pts = [...(data?.points ?? [])].sort((a, b) => a.vol - b.vol);
  const cdi = data?.cdi ?? null;
  return {
    draw(ctx, W, H, t) {
      ctx.clearRect(0, 0, W, H);
      if (pts.length < 3) return;
      const { left, right, top, bot } = box(W, H);
      const ph = phase(t, 22000, 0.25, 0.92);
      ctx.globalAlpha = Math.max(0, ph.alpha);
      const vMax = Math.max(...pts.map((p) => p.vol)) * 1.12;
      const rs = pts.map((p) => p.ret).concat(cdi != null ? [cdi] : [], [0]);
      const rLo = Math.min(...rs) - 5, rHi = Math.max(...rs) + 5;
      const x = (v: number) => left + 10 + (v / vMax) * (right - left - 10);
      const y = (r: number) => bot - ((r - rLo) / (rHi - rLo)) * (bot - top);
      ctx.strokeStyle = `rgba(${C.acc}, 0.25)`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(left + 10, top); ctx.lineTo(left + 10, bot); ctx.lineTo(right, bot); ctx.stroke();
      dashed(ctx, left + 10, y(0), right, y(0), 0.18);
      ctx.font = MONO; ctx.fillStyle = C.text; ctx.textAlign = "right";
      ctx.fillText("volatilidade anual →", right, bot + 16);
      ctx.textAlign = "left"; ctx.fillText("↑ retorno 12m", left + 14, top + 4);
      if (cdi != null) {
        ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = `rgba(${C.amber}, 0.6)`; ctx.beginPath(); ctx.moveTo(left + 10, y(cdi)); ctx.lineTo(right, y(cdi)); ctx.stroke(); ctx.restore();
        ctx.fillStyle = `rgba(${C.amber}, 0.85)`; ctx.textAlign = "right"; ctx.fillText(`CDI ${nf(cdi, 2)}% a.a.`, right, y(cdi) - 5);
      }
      const n = Math.max(1, Math.round(pts.length * ph.build));
      const focus = ph.scan >= 0 ? Math.min(pts.length - 1, Math.floor(ph.scan * pts.length)) : -1;
      for (let i = 0; i < n; i++) {
        const p = pts[i], col = p.ret < 0 ? C.bad : cdi != null && p.ret >= cdi ? C.good : C.acc;
        const px = x(p.vol), py = y(p.ret);
        ctx.fillStyle = `rgba(${col}, ${focus === i ? 1 : 0.75})`; ctx.fillRect(px - 3, py - 3, 6, 6);
        if (focus === i) { ctx.strokeStyle = `rgba(${col}, 0.9)`; ctx.strokeRect(px - 7.5, py - 7.5, 15, 15); }
        ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.fillText(p.sym, px + 7, py + 3);
      }
      if (focus >= 0) {
        const p = pts[focus];
        readout(ctx, x(p.vol), y(p.ret), [`${p.sym}`, `vol ${nf(p.vol, 1)}%  ·  12m ${p.ret >= 0 ? "+" : ""}${nf(p.ret, 1)}%`], left, right, top);
      }
      header(ctx, "RISCO × RETORNO · ATIVOS DO RADAR · 12 MESES · B3 via Yahoo Finance", right, top);
      ctx.globalAlpha = 1;
    },
  };
}

// ───────────────────────── 3D: projeção em perspectiva (canvas 2D, sem biblioteca) ─────────────────────────

type V3 = [number, number, number];
type Cam = { a: number; b: number; ox: number; oy: number; k: number; d: number };
/** Gira em Y (a) e inclina em X (b), depois projeta com perspectiva. Devolve [x, y, profundidade]. */
function proj(p: V3, c: Cam): V3 {
  const [x, y, z] = p;
  const x1 = x * Math.cos(c.a) - z * Math.sin(c.a), z1 = x * Math.sin(c.a) + z * Math.cos(c.a);
  const y2 = y * Math.cos(c.b) - z1 * Math.sin(c.b), z2 = y * Math.sin(c.b) + z1 * Math.cos(c.b);
  const s = c.d / (c.d + z2);
  return [c.ox + x1 * s * c.k, c.oy - y2 * s * c.k, z2];
}
function poly(ctx: Ctx, pts: V3[], fill: string, stroke?: string) {
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
function camera(W: number, H: number, t: number, spin: number, tilt: number, size: number): Cam {
  PTR.x += (PTR.tx - PTR.x) * 0.06; PTR.y += (PTR.ty - PTR.y) * 0.06;
  const wide = W > 760;
  return { a: (t < 0 ? 0.6 : t * spin) + PTR.x * 0.5, b: tilt + PTR.y * 0.18, ox: wide ? W * 0.74 : W / 2, oy: H * 0.6, k: Math.min(wide ? W * 0.11 : W * 0.2, H * 0.34) * size, d: 9 };
}
const floorGrid = (ctx: Ctx, cam: Cam, n: number, half: number, a = 0.09) => {
  ctx.strokeStyle = `rgba(${C.acc}, ${a})`; ctx.lineWidth = 1;
  for (let i = 0; i <= n; i++) {
    const v = -half + (i / n) * 2 * half;
    for (const [p, q] of [[[v, 0, -half], [v, 0, half]], [[-half, 0, v], [half, 0, v]]] as Array<[V3, V3]>) {
      const A = proj(p, cam), B = proj(q, cam); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    }
  }
};

export type FxBar = { sym: string; chg: number; sector: string; cap: number };

/** Mapa 3D da B3: cada prédio é uma ação; altura = variação do dia, base = valor de mercado, cor = alta ou queda. */
function cityScene(data?: FxData): Scene {
  const bars = data?.bars ?? [];
  const cols = 8, rows = Math.ceil(bars.length / cols), half = Math.max(cols, rows) / 2;
  const capMax = Math.max(1, ...bars.map((b) => b.cap));
  const cells = bars.map((b, i) => {
    const cx = (i % cols) - cols / 2 + 0.5, cz = Math.floor(i / cols) - rows / 2 + 0.5;
    const w = 0.28 + 0.42 * Math.sqrt(b.cap / capMax), h = 0.1 + (Math.min(6, Math.abs(b.chg)) / 6) * 1.5;
    return { ...b, cx, cz, w, h };
  });
  const movers = [...cells].sort((a, b) => Math.abs(b.chg) - Math.abs(a.chg)).slice(0, 3).map((c) => c.sym);
  return {
    draw(ctx, W, H, t) {
      ctx.clearRect(0, 0, W, H);
      if (cells.length < 8) return;
      const cam = camera(W, H, t, 0.00009, 0.62, 0.3);
      cam.oy = H * 0.66;
      const grow = t < 0 ? 1 : ease((t % 26000) / 2600);
      floorGrid(ctx, cam, Math.ceil(half * 2), half + 0.5);
      const order = cells.map((c) => ({ c, z: proj([c.cx, 0, c.cz], cam)[2] })).sort((a, b) => b.z - a.z);
      for (const { c } of order) {
        const h = c.h * grow, w = c.w / 2, col = c.chg >= 0 ? C.good : C.bad;
        const P = (dx: number, y: number, dz: number) => proj([c.cx + dx, y, c.cz + dz], cam);
        const b0 = P(-w, 0, -w), b1 = P(w, 0, -w), b2 = P(w, 0, w), b3 = P(-w, 0, w);
        const t0 = P(-w, h, -w), t1 = P(w, h, -w), t2 = P(w, h, w), t3 = P(-w, h, w);
        const faces: Array<[V3[], number]> = [[[b0, b1, t1, t0], 0.16], [[b1, b2, t2, t1], 0.24], [[b2, b3, t3, t2], 0.16], [[b3, b0, t0, t3], 0.24]];
        faces.sort((f, g) => g[0].reduce((s, p) => s + p[2], 0) - f[0].reduce((s, p) => s + p[2], 0));
        for (const [f, a] of faces) poly(ctx, f, `rgba(${col}, ${a})`, `rgba(${col}, 0.32)`);
        poly(ctx, [t0, t1, t2, t3], `rgba(${col}, 0.55)`, `rgba(${col}, 0.8)`);
        if (movers.includes(c.sym) && grow > 0.9) {
          const top = P(0, h + 0.15, 0);
          ctx.font = MONO; ctx.textAlign = "center"; ctx.fillStyle = `rgba(${col}, 0.95)`;
          ctx.fillText(`${c.sym} ${c.chg >= 0 ? "+" : ""}${nf(c.chg, 2)}%`, top[0], top[1]);
        }
      }
      header(ctx, "B3 EM 3D · ALTURA = VARIAÇÃO DO DIA · BASE = VALOR DE MERCADO · brapi.dev", W - 30, H * 0.2);
    },
  };
}

/** Holograma da estrutura a termo: as curvas reais do Tesouro como fitas 3D sobre uma base projetada. */
function curve3dScene(data?: FxData): Scene {
  const curves = (data?.curves ?? []).filter((c) => c.pts.length >= 3);
  const all = curves.flatMap((c) => c.pts);
  const tMax = all.length ? Math.max(...all.map((p) => p.t)) : 1;
  const X = (tt: number) => -2.4 + (Math.log(1 + tt) / Math.log(1 + tMax)) * 4.8;
  // Cada curva na própria escala (Prefixado ~14% e IPCA+ ~7% juntos achatariam uma delas); os rótulos mostram as taxas reais
  const scales = curves.map((c) => { const vs = c.pts.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs), mid = (lo + hi) / 2, half = Math.max(0.4, (hi - lo) / 2); return { lo: mid - half, hi: mid + half }; });
  const Y = (v: number, ci: number) => 0.35 + ((v - scales[ci].lo) / (scales[ci].hi - scales[ci].lo)) * 1.4;
  const tint = ["125, 211, 252", C.amber];
  return {
    draw(ctx, W, H, t) {
      ctx.clearRect(0, 0, W, H);
      if (!curves.length) return;
      const cam = camera(W, H, t < 0 ? -1 : 0, 0, 0.38, 0.5);
      cam.a = t < 0 ? -0.45 : -0.45 + Math.sin(t / 7000) * 0.32 + PTR.x * 0.5;
      const flick = t < 0 ? 1 : 0.92 + 0.08 * Math.sin(t / 90) * Math.sin(t / 37);
      floorGrid(ctx, cam, 12, 2.6, 0.07 * flick);
      // anel da base do projetor
      ctx.strokeStyle = `rgba(${C.acc}, ${0.25 * flick})`; ctx.beginPath();
      for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2, p = proj([Math.cos(a) * 2.7, 0, Math.sin(a) * 1.6], cam); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
      ctx.stroke();
      const scanX = t < 0 ? 99 : -2.6 + ((t / 5200) % 1) * 5.2;
      curves.forEach((c, ci) => {
        const z = (ci - (curves.length - 1) / 2) * 1.3, col = tint[ci % 2];
        const top = c.pts.map((p) => proj([X(p.t), Y(p.v, ci), z], cam)), base = c.pts.map((p) => proj([X(p.t), 0, z], cam));
        // cortina translúcida entre a curva e a base
        for (let i = 1; i < top.length; i++) poly(ctx, [base[i - 1], base[i], top[i], top[i - 1]], `rgba(${col}, ${0.07 * flick})`);
        // linhas de varredura horizontais (efeito de projeção)
        ctx.strokeStyle = `rgba(${col}, ${0.12 * flick})`;
        for (let k = 1; k < 6; k++) {
          ctx.beginPath();
          c.pts.forEach((p, i) => { const q = proj([X(p.t), Y(p.v, ci) * (k / 6), z], cam); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
          ctx.stroke();
        }
        ctx.strokeStyle = `rgba(${col}, ${0.95 * flick})`; ctx.lineWidth = 1.6; ctx.beginPath();
        top.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.lineWidth = 1;
        c.pts.forEach((p, i) => {
          ctx.strokeStyle = `rgba(${col}, ${0.25 * flick})`; ctx.beginPath(); ctx.moveTo(base[i][0], base[i][1]); ctx.lineTo(top[i][0], top[i][1]); ctx.stroke();
          ctx.fillStyle = `rgba(${col}, 0.95)`; ctx.fillRect(top[i][0] - 2, top[i][1] - 2, 4, 4);
          const near = Math.abs(X(p.t) - scanX) < 0.28;
          if (near || t < 0 && i === c.pts.length - 1) {
            ctx.font = MONO; ctx.textAlign = "left"; ctx.fillStyle = `rgba(${col}, 1)`;
            ctx.fillText(`${p.year} ${nf(p.v, 2)}%`, top[i][0] + 6, top[i][1] - 6);
          }
        });
        const end = top.at(-1)!;
        ctx.font = MONO; ctx.textAlign = "left"; ctx.fillStyle = `rgba(${col}, 0.75)`;
        ctx.fillText(ci ? "IPCA+ (real)" : "PREFIXADO", end[0] + 8, end[1] + 12);
      });
      // plano de varredura
      if (scanX < 3) {
        const q = [[scanX, 0, -1.4], [scanX, 0, 1.4], [scanX, 1.9, 1.4], [scanX, 1.9, -1.4]].map((v) => proj(v as V3, cam));
        poly(ctx, q, `rgba(${C.acc}, 0.035)`, `rgba(${C.acc}, 0.12)`);
      }
      header(ctx, `HOLOGRAMA · CURVAS DO TESOURO DIRETO${data?.asOf ? ` · ${data.asOf}` : ""}`, W - 30, H * 0.2);
    },
  };
}

/** No celular a cena fica atrás do texto da página: só as linhas, sem números nem rótulos. */
const linesOnlyOnPhone = (make: (d?: FxData) => Scene) => (d?: FxData): Scene => {
  const sc = make(d);
  return {
    init: sc.init,
    draw(ctx, W, H, t, dt) {
      if (W > 760) { sc.draw(ctx, W, H, t, dt); return; }
      NO_TEXT = true; ctx.fillText = () => {};
      try { sc.draw(ctx, W, H, t, dt); } finally { NO_TEXT = false; delete (ctx as { fillText?: unknown }).fillText; }
    },
  };
};

const SCENES = {
  curve: curveScene, rain: rainScene, index: linesOnlyOnPhone(indexScene), macro: linesOnlyOnPhone(macroScene), scatter: linesOnlyOnPhone(scatterScene),
  city: linesOnlyOnPhone(cityScene), curve3d: linesOnlyOnPhone(curve3dScene),
};

/** Cena de fundo do topo das páginas. Todo número exibido vem de dado real (Tesouro Direto, Banco Central, B3). */
export function PageFxCanvas({ variant, data }: { variant: keyof typeof SCENES; data?: FxData }) {
  const make = useMemo(() => () => SCENES[variant](data), [variant, data]);
  const ref = useScene(make);
  return <canvas ref={ref} className={`pagefx pagefx-${variant}`} aria-hidden />;
}
