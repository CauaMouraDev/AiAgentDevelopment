"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/**
 * Logo interativo do FinAgent AI: escudo hexagonal duplo com arcos de radar, núcleo hexagonal
 * holográfico com visor, equalizador de voz, centelha de IA e a sigla "AI".
 * Ao "consultar", o núcleo gira em 3D (duas voltas), o escudo balança, tudo fica verde-esmeralda,
 * as ondas de voz se agitam e um gráfico de alta sobe por trás do visor.
 * Na primeira vez que aparece, o núcleo nasce de uma rede neural: os neurônios chegam, as sinapses se ligam,
 * um sinal atravessa as camadas e a rede se condensa no hexágono.
 *
 * - variant "full": com aura, grade hexagonal de telemetria e feixes de dados (vitrines grandes).
 * - variant "mark": versão enxuta para botões, títulos e cabeçalhos.
 * Com movimento reduzido (sistema ou botão de pausa do site), desenha só a forma final.
 * Fora da tela ou com a aba oculta, a animação para.
 */

export type FinAgentLogoHandle = { analyze: () => void; assemble: (thenAnalyze?: boolean) => void };
export type FinAgentStatus = "assembling" | "processing" | "idle";

type Props = {
  size: number;
  variant?: "full" | "mark";
  /** Sintetiza em cubinhos ao aparecer pela primeira vez. */
  intro?: boolean;
  /** Faz uma consulta sozinho logo depois da síntese. */
  autoAnalyze?: boolean;
  clickToAnalyze?: boolean;
  hoverAnalyze?: boolean;
  analyzeDuration?: number; // segundos
  assemblyDuration?: number; // segundos
  className?: string;
  label?: string;
  onStatus?: (s: FinAgentStatus) => void;
};

type RGB = [number, number, number];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1).toFixed(3)})`;

/** Índigo/ciano cognitivo → esmeralda "insight". */
function palette(g: number) {
  return {
    primary: mix([129, 140, 248], [16, 235, 148], g),
    bright: mix([34, 211, 238], [185, 255, 224], g),
    deep: mix([30, 27, 75], [6, 78, 59], g),
    accent: mix([167, 139, 250], [52, 211, 153], g),
  };
}
type Pal = ReturnType<typeof palette>;

// Série fixa e decorativa do gráfico de alta (não é cotação real)
const SERIES: Array<[number, number]> = [
  [0.62, 0.14], [0.59, 0.12], [0.61, 0.18], [0.54, 0.24], [0.56, 0.15], [0.49, 0.28], [0.43, 0.34], [0.46, 0.2], [0.48, 0.16], [0.4, 0.31],
  [0.34, 0.38], [0.37, 0.22], [0.32, 0.26], [0.25, 0.42], [0.28, 0.25], [0.3, 0.19], [0.21, 0.36], [0.13, 0.48], [0.17, 0.29], [0.14, 0.22],
  [0.05, 0.45], [-0.02, 0.52], [0.02, 0.3], [-0.01, 0.24], [-0.12, 0.56], [-0.19, 0.62], [-0.15, 0.33], [-0.18, 0.28], [-0.3, 0.68], [-0.37, 0.74],
  [-0.32, 0.41], [-0.35, 0.35], [-0.48, 0.79], [-0.56, 0.85], [-0.52, 0.46], [-0.6, 0.88], [-0.68, 0.96],
];

/** Rede neural que forma o núcleo: camadas de neurônios, sinapses e uma passagem de sinal (forward pass). */
type Neuron = { x: number; y: number; layer: number; sx: number; sy: number; delay: number };
type Synapse = { a: number; b: number; layer: number; jitter: number };

function buildNetwork(layers: number[]): { nodes: Neuron[]; edges: Synapse[] } {
  const nodes: Neuron[] = [];
  const idx: number[][] = [];
  const L = layers.length;
  layers.forEach((n, l) => {
    idx.push([]);
    const x = lerp(-0.62, 0.62, l / (L - 1));
    // Margens calculadas para que todos os neurônios (e o halo) fiquem dentro do hexágono do núcleo
    const span = Math.min(0.6, 0.17 * (n - 1));
    for (let j = 0; j < n; j++) {
      const y = n === 1 ? 0 : lerp(-span, span, j / (n - 1));
      const h = Math.abs((Math.sin(l * 37.7 + j * 11.3) * 43758.5453) % 1);
      const ang = Math.atan2(y, x || 0.001) + (h - 0.5) * 1.6;
      const d = 1.7 + h * 1.1;
      idx[l].push(nodes.length);
      nodes.push({ x, y, layer: l, sx: Math.cos(ang) * d, sy: Math.sin(ang) * d, delay: l * 0.07 + j * 0.018 });
    }
  });
  const edges: Synapse[] = [];
  for (let l = 0; l < L - 1; l++)
    for (const a of idx[l]) for (const b of idx[l + 1]) edges.push({ a, b, layer: l, jitter: Math.abs((Math.sin(a * 12.9 + b * 78.2) * 43758.5) % 1) });
  return { nodes, edges };
}

const calm = () =>
  typeof window !== "undefined" &&
  (document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);

export const FinAgentLogo = forwardRef<FinAgentLogoHandle, Props>(function FinAgentLogo(
  { size, variant = "mark", intro = false, autoAnalyze = false, clickToAnalyze = false, hoverAnalyze = false, analyzeDuration = 2.6, assemblyDuration = 1.7, className = "", label, onStatus },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const statusCb = useRef(onStatus);
  statusCb.current = onStatus;
  const api = useRef<FinAgentLogoHandle>({ analyze: () => {}, assemble: () => {} });
  useImperativeHandle(ref, () => ({ analyze: () => api.current.analyze(), assemble: (t) => api.current.assemble(t) }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const c = ctx;
    const full = variant === "full";
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    const cx = size / 2, cy = size / 2;
    // "mark" deixa folga para os arcos de radar, os nós e o brilho não serem cortados na borda do canvas
    const shieldR = full ? size * 0.28 : size * 0.43;
    const coreR = shieldR * 0.58;
    const tiny = size < 40; // em 24-32 px, só o essencial
    // Abaixo deste tamanho, o selo "AI", a centelha e o mostrador viram ruído e se sobrepõem ao visor
    const detailed = shieldR * 0.58 >= 30;
    const net = buildNetwork(full ? [3, 5, 4, 5, 3] : tiny ? [2, 3, 2] : [3, 4, 3]);
    const streams = full
      ? Array.from({ length: 28 }, (_, i) => ({ angle: (i / 28) * Math.PI * 2, dist: 1.15 + (i % 5) * 0.11, len: shieldR * (0.05 + (i % 4) * 0.03), speed: 0.25 + (i % 6) * 0.08, phase: i * 0.95 }))
      : [];

    const st = {
      assembling: false, assemblyStart: 0,
      processing: false, processStart: 0,
      flip: 0, frame: 0, greenMix: 0, chartProgress: 0, chartAlpha: 0, voice: 0.25,
      pendingAnalyze: false,
      ripples: [] as Array<{ start: number; dur: number; max: number; green: boolean }>,
    };

    /* ---------- desenho ---------- */

    function hexPath(x: number, y: number, r: number) {
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
    }

    function background(now: number) {
      const p = palette(st.greenMix);
      const auraR = shieldR * (1.7 + st.greenMix * 0.2);
      const g = c.createRadialGradient(cx, cy, shieldR * 0.12, cx, cy, auraR);
      g.addColorStop(0, rgba(p.primary, 0.22 + st.greenMix * 0.15));
      g.addColorStop(0.5, rgba(p.accent, 0.1));
      g.addColorStop(1, "rgba(2,4,10,0)");
      c.fillStyle = g;
      c.beginPath(); c.arc(cx, cy, auraR, 0, Math.PI * 2); c.fill();

      c.save();
      c.translate(cx, cy);
      c.rotate(now * 0.03 * (1 + st.greenMix * 2));
      c.strokeStyle = rgba(p.primary, 0.13 + st.greenMix * 0.06);
      c.lineWidth = 1;
      hexPath(0, 0, shieldR * 1.32); c.stroke();
      c.setLineDash([6, 10]);
      hexPath(0, 0, shieldR * 1.52); c.stroke();
      c.restore();

      for (const s of streams) {
        const a = s.angle + now * s.speed * 0.25;
        const r = shieldR * s.dist + Math.sin(now * 2.5 + s.phase) * shieldR * 0.04;
        c.strokeStyle = rgba(p.bright, 0.18 + 0.22 * Math.sin(now * 3 + s.phase));
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        c.lineTo(cx + Math.cos(a) * (r + s.len), cy + Math.sin(a) * (r + s.len));
        c.stroke();
      }
    }

    function shield(now: number) {
      const R = shieldR, p = palette(st.greenMix);
      c.save();
      c.translate(cx, cy);
      c.rotate(st.frame);

      // Três arcos de radar com nós sensores
      c.save();
      c.rotate(-st.frame * 1.5 + now * 0.35);
      const rr = R * 1.0;
      c.strokeStyle = rgba(p.bright, 0.6);
      c.lineWidth = Math.max(1.2, R * 0.022);
      for (let i = 0; i < 3; i++) {
        const a0 = (i * Math.PI * 2) / 3 + 0.18, a1 = a0 + (Math.PI * 2) / 3 - 0.36;
        c.beginPath(); c.arc(0, 0, rr, a0, a1); c.stroke();
        if (!tiny) {
          c.fillStyle = "#ffffff";
          c.beginPath(); c.arc(Math.cos(a1) * rr, Math.sin(a1) * rr, Math.max(1.4, R * 0.024), 0, Math.PI * 2); c.fill();
        }
      }
      c.restore();

      // Corpo do escudo hexagonal chanfrado com cavidade
      c.save();
      c.shadowColor = rgba(p.primary, 0.5 + st.greenMix * 0.25);
      c.shadowBlur = full ? R * 0.26 : R * 0.12;
      c.shadowOffsetY = R * 0.03;
      hexPath(0, 0, R * 0.9);
      for (let i = 5; i >= 0; i--) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        const px = Math.cos(a) * R * 0.62, py = Math.sin(a) * R * 0.62;
        if (i === 5) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
      const fg = c.createLinearGradient(-R, -R, R, R);
      const green = st.greenMix >= 0.5;
      fg.addColorStop(0, green ? "#047857" : "#3730a3");
      fg.addColorStop(0.35, green ? "#064e3b" : "#1e1b4b");
      fg.addColorStop(0.65, green ? "#065f46" : "#312e81");
      fg.addColorStop(1, green ? "#022c22" : "#172554");
      c.fillStyle = fg;
      c.fill("evenodd");
      c.restore();

      hexPath(0, 0, R * 0.9);
      c.strokeStyle = rgba(p.bright, 0.75);
      c.lineWidth = Math.max(1, R * 0.018);
      c.stroke();
      hexPath(0, 0, R * 0.62);
      c.strokeStyle = rgba(p.primary, 0.7);
      c.lineWidth = Math.max(0.8, R * 0.014);
      c.stroke();

      if (!tiny) {
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 - Math.PI / 2;
          c.strokeStyle = rgba(p.bright, 0.45);
          c.lineWidth = Math.max(0.8, R * 0.012);
          c.beginPath();
          c.moveTo(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62);
          c.lineTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9);
          c.stroke();
          if (i === 0 || i === 3) {
            c.fillStyle = "#ffffff";
            c.beginPath(); c.arc(Math.cos(a) * R * 0.76, Math.sin(a) * R * 0.76, Math.max(1.4, R * 0.024), 0, Math.PI * 2); c.fill();
          }
        }
      }
      c.restore();
    }

    function assembly(progress: number) {
      const R = coreR, p = palette(0);
      const L = net.nodes[net.nodes.length - 1].layer;
      const fade = progress > 0.82 ? 1 - (progress - 0.82) / 0.18 : 1;
      const pos = net.nodes.map((n) => {
        const lt = clamp((progress - n.delay) / 0.3, 0, 1);
        const e = easeOutBack(lt);
        // No fim, a rede se condensa em direção ao centro do hexágono
        const k = progress > 0.82 ? lerp(1, 0.55, easeInOutCubic((progress - 0.82) / 0.18)) : 1;
        return { x: cx + lerp(n.sx, n.x, e) * R * k, y: cy + lerp(n.sy, n.y, e) * R * k, a: clamp(lt * 1.5, 0, 1) };
      });

      const aura = c.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.25);
      aura.addColorStop(0, rgba(p.primary, 0.3 * progress));
      aura.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = aura;
      c.beginPath(); c.arc(cx, cy, R * 1.25, 0, Math.PI * 2); c.fill();

      // Sinapses: cada camada se liga à seguinte, da esquerda para a direita
      c.lineCap = "round";
      for (const ed of net.edges) {
        const t = clamp((progress - 0.22 - ed.layer * 0.07 - ed.jitter * 0.05) / 0.18, 0, 1);
        if (t <= 0) continue;
        const A = pos[ed.a], B = pos[ed.b];
        c.strokeStyle = rgba(p.bright, 0.28 * Math.min(A.a, B.a) * fade);
        c.lineWidth = full ? 1 : 0.7;
        c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(lerp(A.x, B.x, t), lerp(A.y, B.y, t)); c.stroke();
      }

      // Passagem de sinal: pulsos atravessam as camadas e acendem os neurônios
      const pass = (progress - 0.48) / 0.34; // 0 → 1
      const active = new Set<number>();
      if (pass > 0 && pass < 1.15) {
        for (const ed of net.edges) {
          const f = pass * L - ed.layer - ed.jitter * 0.25;
          if (f < 0 || f > 1) { if (f > 1) active.add(ed.b); continue; }
          const A = pos[ed.a], B = pos[ed.b];
          const x = lerp(A.x, B.x, f), y = lerp(A.y, B.y, f);
          c.save();
          c.shadowColor = "#a5f3fc"; c.shadowBlur = full ? 8 : 4;
          c.fillStyle = rgba(p.bright, 0.95 * fade);
          c.beginPath(); c.arc(x, y, Math.max(0.8, R * (full ? 0.028 : 0.04)), 0, Math.PI * 2); c.fill();
          c.restore();
          active.add(ed.a);
        }
      }

      // Neurônios
      net.nodes.forEach((n, i) => {
        const q = pos[i];
        if (q.a <= 0) return;
        const on = active.has(i);
        const r = Math.max(1, R * (full ? 0.038 : 0.06)) * (on ? 1.35 : 1);
        c.save();
        c.globalAlpha = q.a * fade;
        c.shadowColor = on ? "#ffffff" : rgba(p.primary, 0.9); c.shadowBlur = on ? 12 : 6;
        c.fillStyle = on ? "#ffffff" : rgba(p.accent, 0.95);
        c.beginPath(); c.arc(q.x, q.y, r, 0, Math.PI * 2); c.fill();
        if (full) { c.strokeStyle = rgba(p.bright, 0.7); c.lineWidth = 1; c.beginPath(); c.arc(q.x, q.y, r * 1.7, 0, Math.PI * 2); c.stroke(); }
        c.restore();
      });

      // O hexágono do núcleo se desenha em volta da rede
      if (progress > 0.6) {
        const t = easeOutCubic((progress - 0.6) / 0.4);
        hexPath(cx, cy, R * 0.96);
        c.save();
        c.setLineDash([R * 6 * t, R * 6]);
        c.strokeStyle = rgba(p.bright, 0.9);
        c.lineWidth = Math.max(1, R * 0.028);
        c.shadowColor = rgba(p.bright, 0.8); c.shadowBlur = full ? 12 : 4;
        c.stroke();
        c.restore();
      }
    }

    function chart(R: number) {
      if (st.chartAlpha <= 0.01 || st.chartProgress <= 0.01) return;
      const clipR = R * 0.88;
      const pts = SERIES.map(([y, vol], i) => ({ x: lerp(-0.72, 0.7, i / (SERIES.length - 1)), y, vol }));
      c.save();
      c.globalAlpha = clamp(st.chartAlpha, 0, 1);
      hexPath(0, 0, clipR); c.clip();

      if (full) {
        c.strokeStyle = "rgba(16,235,148,0.14)"; c.lineWidth = 0.85; c.setLineDash([2, 3]);
        for (let g = -2; g <= 2; g++) {
          c.beginPath(); c.moveTo(-clipR, g * clipR * 0.32); c.lineTo(clipR, g * clipR * 0.32); c.stroke();
          c.beginPath(); c.moveTo(g * clipR * 0.34, -clipR); c.lineTo(g * clipR * 0.34, clipR); c.stroke();
        }
        c.setLineDash([]);
      }

      const segs = pts.length - 1;
      const exact = st.chartProgress * segs;
      const maxIdx = Math.min(segs - 1, Math.floor(exact));
      const frac = exact - maxIdx;
      const act = pts.slice(0, maxIdx + 1).map((q) => ({ x: q.x * clipR, y: q.y * clipR, vol: q.vol }));
      const a = pts[maxIdx], b = pts[Math.min(segs, maxIdx + 1)];
      const tipX = lerp(a.x, b.x, frac) * clipR, tipY = lerp(a.y, b.y, frac) * clipR;
      act.push({ x: tipX, y: tipY, vol: lerp(a.vol, b.vol, frac) });

      const base = clipR * 0.78;
      if (full) {
        const bw = Math.max(1.8, ((clipR * 1.4) / pts.length) * 0.58);
        act.forEach((q, i) => {
          const up = q.y <= (i > 0 ? act[i - 1].y : q.y + 1);
          const bh = q.vol * clipR * 0.24;
          c.fillStyle = up ? "rgba(16,245,145,0.32)" : "rgba(248,113,113,0.24)";
          c.fillRect(q.x - bw / 2, base - bh, bw, bh);
        });
      }
      const ag = c.createLinearGradient(0, -clipR * 0.68, 0, base);
      ag.addColorStop(0, "rgba(16,245,145,0.36)");
      ag.addColorStop(0.65, "rgba(16,185,129,0.10)");
      ag.addColorStop(1, "rgba(6,95,65,0)");
      c.beginPath(); c.moveTo(act[0].x, base);
      act.forEach((q) => c.lineTo(q.x, q.y));
      c.lineTo(tipX, base); c.closePath(); c.fillStyle = ag; c.fill();

      if (full) {
        c.strokeStyle = "rgba(56,248,226,0.55)"; c.lineWidth = Math.max(1.1, R * 0.013);
        c.beginPath();
        let ema = act[0].y;
        c.moveTo(act[0].x, ema);
        for (let i = 1; i < act.length; i++) { ema = lerp(ema, act[i].y, 0.34); c.lineTo(act[i].x, ema); }
        c.stroke();
      }

      c.save();
      c.shadowColor = "#10ff96"; c.shadowBlur = R * 0.13;
      c.strokeStyle = "#7dffca"; c.lineWidth = Math.max(1.2, R * 0.025); c.lineJoin = "miter"; c.miterLimit = 2;
      c.beginPath(); c.moveTo(act[0].x, act[0].y);
      for (let i = 1; i < act.length; i++) c.lineTo(act[i].x, act[i].y);
      c.stroke();
      c.restore();

      if (full) {
        c.strokeStyle = "rgba(125,255,202,0.42)"; c.lineWidth = 0.9; c.setLineDash([2, 2]);
        c.beginPath(); c.moveTo(-clipR, tipY); c.lineTo(clipR, tipY); c.moveTo(tipX, -clipR); c.lineTo(tipX, clipR); c.stroke();
        c.setLineDash([]);
      }
      c.fillStyle = "#ffffff"; c.shadowColor = "#10ff96"; c.shadowBlur = 12;
      c.beginPath(); c.arc(tipX, tipY, Math.max(1.6, R * 0.034), 0, Math.PI * 2); c.fill();
      c.restore();
    }

    function avatar(R: number, p: Pal, now: number) {
      // Anel de telemetria com 24 traços
      if (detailed) {
        const dialR = R * 0.72;
        c.strokeStyle = rgba(p.primary, 0.35); c.lineWidth = 1;
        c.beginPath(); c.arc(0, 0, dialR, 0, Math.PI * 2); c.stroke();
        for (let i = 0; i < 24; i++) {
          const a = (i * Math.PI) / 12, major = i % 3 === 0;
          c.strokeStyle = major ? rgba(p.bright, 0.75) : rgba(p.primary, 0.38);
          c.lineWidth = major ? 1.5 : 0.9;
          const r2 = dialR - R * (major ? 0.06 : 0.03);
          c.beginPath(); c.moveTo(Math.cos(a) * dialR, Math.sin(a) * dialR); c.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); c.stroke();
        }
      }

      // Equalizador de voz
      const n = tiny ? 5 : 7;
      const gap = R * (tiny ? 0.12 : 0.082);
      const bw = Math.max(tiny ? 1.6 : 2.2, R * (tiny ? 0.06 : 0.034));
      const x0 = -((n - 1) * gap) / 2;
      c.save();
      c.shadowColor = rgba(p.bright, 0.85); c.shadowBlur = R * 0.12;
      for (let i = 0; i < n; i++) {
        const d = Math.abs(i - (n - 1) / 2);
        const env = 1 - (d / ((n - 1) / 2 + 0.6)) * 0.55;
        const wave = Math.abs(Math.sin(now * (4.2 + st.greenMix * 4.5) + i * 1.15));
        const bh = R * 0.09 + wave * R * (0.28 + st.voice * 0.24) * env;
        const bx = x0 + i * gap - bw / 2, by = -bh / 2;
        const g = c.createLinearGradient(0, by, 0, by + bh);
        g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, rgba(p.bright, 0.95)); g.addColorStop(1, rgba(p.primary, 0.85));
        c.fillStyle = g;
        c.beginPath();
        if (c.roundRect) c.roundRect(bx, by, bw, bh, bw / 2); else c.rect(bx, by, bw, bh);
        c.fill();
      }
      c.restore();

      // Visor (lente) superior e inferior
      const vr = R * 0.48;
      c.strokeStyle = rgba(p.bright, 0.88); c.lineWidth = Math.max(1, R * 0.024);
      c.beginPath(); c.arc(0, 0, vr, -Math.PI * 0.78, -Math.PI * 0.22); c.stroke();
      c.beginPath(); c.arc(0, 0, vr, Math.PI * 0.22, Math.PI * 0.78); c.stroke();

      if (!detailed) return;
      // Centelha de IA
      // Simétrica ao selo "AI": entre o arco superior do visor e os traços do mostrador
      const ss = R * 0.07 * (1 + Math.sin(now * 4) * 0.08);
      c.save();
      c.translate(0, -R * 0.585);
      c.fillStyle = "#ffffff"; c.shadowColor = rgba(p.bright, 0.9); c.shadowBlur = 10;
      c.beginPath();
      c.moveTo(0, -ss); c.quadraticCurveTo(0, 0, ss, 0); c.quadraticCurveTo(0, 0, 0, ss); c.quadraticCurveTo(0, 0, -ss, 0); c.quadraticCurveTo(0, 0, 0, -ss);
      c.closePath(); c.fill();
      c.restore();

      // Selo "AI" entre o arco inferior do visor (0,48R) e os traços do mostrador (0,66R); só quando fica legível
      const fs = R * 0.14;
      if (fs < 6) return;
      c.font = `700 ${fs.toFixed(1)}px "Share Tech Mono", ui-monospace, monospace`;
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillStyle = rgba(p.bright, 0.95);
      c.fillText("AI", 0, R * 0.585);
    }

    function core(now: number) {
      const R = coreR, p = palette(st.greenMix);
      const cosA = Math.cos(st.flip);
      const sx = Math.max(0.06, Math.abs(cosA));
      const thick = R * 0.1 * Math.sin(Math.abs(st.flip) % Math.PI);
      c.save();
      c.translate(cx, cy);

      const halo = c.createRadialGradient(0, 0, R * 0.18, 0, 0, R * 1.25);
      halo.addColorStop(0, rgba(p.primary, 0.36 + st.greenMix * 0.2));
      halo.addColorStop(0.7, rgba(p.accent, 0.14));
      halo.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = halo;
      c.beginPath(); c.arc(0, 0, R * 1.25, 0, Math.PI * 2); c.fill();

      if (thick > 0.5) {
        c.save();
        c.translate((cosA >= 0 ? -1 : 1) * thick * 0.5, 0);
        c.scale(sx, 1);
        hexPath(0, 0, R * 0.96);
        c.fillStyle = rgba(p.deep, 0.94); c.fill();
        c.strokeStyle = rgba(p.bright, 0.8); c.lineWidth = Math.max(1, R * 0.02); c.stroke();
        c.restore();
      }

      c.scale(sx, 1);
      const cg = c.createRadialGradient(-R * 0.25, -R * 0.25, R * 0.05, 0, 0, R);
      cg.addColorStop(0, rgba(p.bright, 0.38));
      cg.addColorStop(0.45, rgba(p.primary, 0.26));
      cg.addColorStop(0.85, rgba(p.deep, 0.82));
      cg.addColorStop(1, rgba(p.accent, 0.55));
      c.save();
      c.shadowColor = rgba(p.primary, 0.6); c.shadowBlur = R * 0.22;
      hexPath(0, 0, R * 0.96); c.fillStyle = cg; c.fill();
      c.restore();

      hexPath(0, 0, R * 0.96);
      c.strokeStyle = rgba(p.bright, 0.9); c.lineWidth = Math.max(1, R * 0.028); c.stroke();
      if (!tiny) {
        hexPath(0, 0, R * 0.88);
        c.strokeStyle = rgba(p.primary, 0.45); c.lineWidth = Math.max(0.8, R * 0.012); c.stroke();
      }

      chart(R);
      avatar(R, p, now);

      if (!tiny) {
        c.save();
        hexPath(0, 0, R * 0.94); c.clip();
        c.fillStyle = rgba(p.bright, 0.05);
        const ls = Math.max(4, R * 0.055);
        for (let y = -R; y < R; y += ls) c.fillRect(-R, y, R * 2, 1.2);
        const off = Math.sin(now * 1.4 + st.flip) * R * 0.45;
        const sg = c.createLinearGradient(-R + off, -R, R * 0.6 + off, R);
        sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.5, rgba(p.bright, 0.22)); sg.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = sg; c.fillRect(-R, -R, R * 2, R * 2);
        c.restore();
      }
      c.restore();
    }

    function ripples(now: number) {
      for (let i = st.ripples.length - 1; i >= 0; i--) {
        const r = st.ripples[i];
        const t = (now - r.start) / r.dur;
        if (t >= 1) { st.ripples.splice(i, 1); continue; }
        c.save();
        c.strokeStyle = rgba(r.green ? [16, 235, 148] : [129, 140, 248], (1 - t) * 0.58);
        c.lineWidth = Math.max(1, (1 - t) * (full ? 3.2 : 1.6));
        hexPath(cx, cy, lerp(coreR * 0.7, r.max, easeOutCubic(t))); c.stroke();
        c.restore();
      }
    }

    /* ---------- ciclo ---------- */

    const sec = () => performance.now() / 1000;
    let raf = 0, running = false, visible = true, lastFrame = 0, lastStatus = "";
    const idleInterval = full ? 0 : 1 / 30;

    function frame(ms: number) {
      raf = 0;
      const now = ms / 1000;
      const busy = st.assembling || st.processing || st.ripples.length > 0;
      if (!busy && idleInterval && now - lastFrame < idleInterval) { schedule(); return; }
      lastFrame = now;
      let prog = 1;
      if (st.assembling) {
        prog = clamp((now - st.assemblyStart) / assemblyDuration, 0, 1);
        if (prog >= 1) { st.assembling = false; if (st.pendingAnalyze) { st.pendingAnalyze = false; startAnalyze(now); } }
      }
      if (st.processing) {
        const t = clamp((now - st.processStart) / analyzeDuration, 0, 1);
        st.flip = easeInOutCubic(t) * Math.PI * 4;
        st.frame = Math.sin(t * Math.PI * 2) * (Math.PI / 3);
        st.voice = 0.25 + Math.sin(t * Math.PI) * 0.75;
        st.greenMix = t < 0.22 ? easeOutCubic(t / 0.22) : t < 0.76 ? 1 : 1 - easeInOutCubic((t - 0.76) / 0.24);
        st.chartProgress = easeOutCubic(clamp((t - 0.12) / 0.62, 0, 1));
        st.chartAlpha = t < 0.16 ? t / 0.16 : t < 0.78 ? 1 : 1 - (t - 0.78) / 0.22;
        if (t >= 1) Object.assign(st, { processing: false, flip: 0, frame: 0, greenMix: 0, chartProgress: 0, chartAlpha: 0, voice: 0.25 });
      } else {
        st.flip = Math.sin(now * 1.3) * 0.045;
        st.voice = 0.22 + Math.sin(now * 2.2) * 0.08;
      }
      const key: FinAgentStatus = st.assembling ? "assembling" : st.processing ? "processing" : "idle";
      if (key !== lastStatus) { lastStatus = key; statusCb.current?.(key); }
      paint(now, prog);
      schedule();
    }

    function paint(now: number, prog = 1) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, size, size);
      if (full) background(now);
      ripples(now);
      shield(now);
      if (st.assembling) assembly(prog);
      else core(now);
    }

    function schedule() {
      if (running && visible && !raf) raf = requestAnimationFrame(frame);
    }

    function startAnalyze(now = sec()) {
      st.assembling = false;
      st.processing = true;
      st.processStart = now;
      st.ripples.push({ start: now, dur: 1.45, max: full ? shieldR * 1.65 : shieldR * 1.05, green: true });
      schedule();
    }

    function startAssembly(now = sec()) {
      Object.assign(st, { assembling: true, assemblyStart: now, processing: false, flip: 0, frame: 0, greenMix: 0, chartProgress: 0, chartAlpha: 0 });
      st.ripples.push({ start: now, dur: 1.1, max: full ? shieldR * 1.35 : shieldR, green: false });
      schedule();
    }

    const still = () => { st.flip = 0; st.voice = 0.4; paint(0.35); };

    api.current = {
      analyze: () => { if (!calm()) startAnalyze(); },
      assemble: (thenAnalyze = false) => { if (calm()) return; st.pendingAnalyze = thenAnalyze; startAssembly(); },
    };

    const sync = () => {
      const should = !calm() && !document.hidden;
      if (should && !running) { running = true; schedule(); }
      if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; still(); }
    };

    still();
    let introDone = !intro;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !introDone) {
        introDone = true;
        if (!calm()) { st.pendingAnalyze = autoAnalyze; startAssembly(); }
      }
      schedule();
    });
    io.observe(canvas);
    sync();
    if (!intro && autoAnalyze && !calm()) startAnalyze();

    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    mq.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    // Fontes carregam depois: redesenha o selo "AI" quando a fonte estiver pronta.
    let disposed = false;
    document.fonts?.ready.then(() => { if (!disposed && !running) still(); });

    const onClick = () => clickToAnalyze && !st.processing && api.current.analyze();
    const onEnter = (e: PointerEvent) => hoverAnalyze && e.pointerType === "mouse" && !st.processing && !st.assembling && api.current.analyze();
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("pointerenter", onEnter);

    return () => {
      disposed = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      mo.disconnect();
      mq.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("pointerenter", onEnter);
    };
  }, [size, variant, intro, autoAnalyze, clickToAnalyze, hoverAnalyze, analyzeDuration, assemblyDuration]);

  return (
    <canvas
      ref={canvasRef}
      className={`fa-logo ${className}`}
      style={{ width: size, height: size }}
      width={size}
      height={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
});
