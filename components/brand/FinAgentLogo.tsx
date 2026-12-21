"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/**
 * Logo holográfico do FinAgent AI (paleta azul-safira → azul-elétrico / ciano).
 * Escudo hexagonal com abertura circular, trilhas de circuito e arcos de radar; no centro, uma esfera 3D
 * com o visor cognitivo (íris, espectro de voz de 11 bandas, centelha de IA e "FIN·AI") e uma rede de neurônios
 * azuis reluzentes. Os neurônios se comportam como elétrons: cada um circula ao redor do visor no próprio caminho
 * (raio, inclinação, velocidade e sentido diferentes), passando por trás e pela frente dele, e as sinapses se
 * ligam e desligam conforme eles se aproximam. Nenhum caminho é desenhado e o conjunto não gira como um bloco.
 * - Síntese: o núcleo circular se monta a partir de cubinhos 3D.
 * - Nada gira: só os neurônios percorrem as órbitas. Na consulta, eles aceleram e brilham, pulsos elétricos atravessam a rede neural
 *   em cascata (ida, volta e ida) e o espectro de voz "fala".
 *
 * - variant "full": com aura, partículas, rede neural de 4 camadas, grade hexagonal e astrolábio (vitrines).
 * - variant "mark": só escudo e núcleo, para botões, títulos e cabeçalhos.
 * Com movimento reduzido (sistema ou botão de pausa do site), desenha só a forma final.
 * Fora da tela ou com a aba oculta, a animação para.
 */

export type FinAgentLogoHandle = { analyze: () => void; assemble: (thenAnalyze?: boolean) => void };
export type FinAgentStatus = "assembling" | "processing" | "idle";

type Props = {
  size: number;
  variant?: "full" | "mark";
  /** Sintetiza o núcleo em cubinhos ao aparecer pela primeira vez. */
  intro?: boolean;
  /** Ativa as sinapses sozinho logo depois da síntese. */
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
const easeOutQuint = (t: number) => 1 - Math.pow(1 - t, 5);
const smooth = (a: number, b: number, t: number) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** Curva de Bézier quadrática: posição ao longo do caminho curvo de cada cubo */
const bez = (a: number, q: number, b: number, t: number) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * q + t * t * b;
const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1).toFixed(3)})`;

/** Azul safira → azul elétrico / ciano reluzente, conforme a energia da consulta. */
function palette(e: number) {
  return {
    primary: mix([59, 130, 246], [56, 189, 248], e),
    accent: mix([34, 211, 238], [125, 249, 255], e),
    bright: mix([186, 230, 253], [224, 242, 254], e),
    deep: mix([15, 23, 66], [12, 42, 98], e),
  };
}
type Pal = ReturnType<typeof palette>;

const hash = (n: number) => Math.abs((Math.sin(n) * 9182.3) % 1);

type Voxel = { nx: number; ny: number; sf: number; delay: number; ox: number; oy: number; qx: number; qy: number; s0: number; shade: number; spin: number };
function buildVoxels(steps: number): Voxel[] {
  const out: Voxel[] = [];
  const step = 2 / steps;
  for (let gy = -steps / 2; gy <= steps / 2; gy++)
    for (let gx = -steps / 2; gx <= steps / 2; gx++) {
      const nx = gx * step, ny = gy * step, d = Math.hypot(nx, ny);
      if (d > 0.94) continue;
      const j = hash(gx * 15.7 + gy * 41.3);
      const ang = Math.atan2(ny, nx) + (j - 0.5) * 1.1, dist = 1.65 + j * 1.95;
      const ox = Math.cos(ang) * dist, oy = Math.sin(ang) * dist;
      // Ponto de controle da curva: desvia para o lado, como um enxame em espiral (sem linha reta)
      const dx = nx - ox, dy = ny - oy, len = Math.hypot(dx, dy) || 1, side = j > 0.5 ? 1 : -1;
      const qx = (ox + nx) / 2 + (-dy / len) * len * 0.34 * side, qy = (oy + ny) / 2 + (dx / len) * len * 0.34 * side;
      out.push({ nx, ny, sf: step * 0.47, delay: clamp(d * 0.46 + j * 0.22, 0, 0.64), ox, oy, qx, qy, s0: 0.14 + j * 0.3, shade: 0.72 + j * 0.35, spin: (j - 0.5) * 2 });
    }
  return out.sort((a, b) => a.ny + a.nx * 0.25 - (b.ny + b.nx * 0.25));
}

/** Rede neural externa de 4 camadas (12 → 12 → 10 → 8) com sinapses e conexões recorrentes. */
type NNode = { layer: number; angle: number; rf: number; size: number; phase: number };
type NEdge = { from: number; to: number; span: number; w: number; phase: number };
function buildNetwork() {
  const nodes: NNode[] = [];
  const ring = (n: number, layer: number, rf: number, size: number, off: number, ph: number, k: number) => {
    for (let i = 0; i < n; i++) nodes.push({ layer, angle: (i * Math.PI * 2) / n - Math.PI / 2 + off, rf, size, phase: i * k + ph });
  };
  ring(12, 0, 1.24, 3.1, 0, 0, 0.45);
  ring(12, 1, 1.07, 2.7, Math.PI / 12, 0.8, 0.6);
  ring(10, 2, 0.87, 2.4, 0, 1.5, 0.75);
  ring(8, 3, 0.68, 2.2, Math.PI / 8, 2.2, 0.95);
  const edges: NEdge[] = [];
  for (let i = 0; i < 12; i++) {
    edges.push({ from: i, to: 12 + i, span: 0, w: 0.9, phase: i * 0.35 });
    edges.push({ from: i, to: 12 + ((i + 11) % 12), span: 0, w: 0.6, phase: i * 0.35 + 1.1 });
  }
  for (let i = 0; i < 12; i++) {
    const m = Math.floor((i / 12) * 10);
    edges.push({ from: 12 + i, to: 24 + m, span: 1, w: 0.95, phase: i * 0.42 + 0.5 });
    edges.push({ from: 12 + i, to: 24 + ((m + 1) % 10), span: 1, w: 0.68, phase: i * 0.42 + 1.7 });
  }
  for (let i = 0; i < 10; i++) {
    const m = Math.floor((i / 10) * 8);
    edges.push({ from: 24 + i, to: 34 + m, span: 2, w: 1, phase: i * 0.52 + 0.9 });
    edges.push({ from: 24 + i, to: 34 + ((m + 1) % 8), span: 2, w: 0.72, phase: i * 0.52 + 2 });
  }
  for (let i = 0; i < 8; i++) edges.push({ from: 34 + i, to: 34 + ((i + 1) % 8), span: 3, w: 0.78, phase: i * 0.65 });
  return { nodes, edges };
}

/** Neurônios com movimento de elétron: cada um tem a própria órbita invisível em volta do visor. */
type Neuron = { a: number; b: number; tilt: number; speed: number; phase: number; size: number };
function buildNeurons(simple: boolean): Neuron[] {
  const n = simple ? 10 : 22;
  return Array.from({ length: n }, (_, i) => {
    const h1 = hash(i * 12.9 + 1.3), h2 = hash(i * 78.2 + 4.1), h3 = hash(i * 37.7 + 9.9), h4 = hash(i * 5.3 + 2.2);
    const a = 0.62 + h1 * 0.3;
    return {
      a, b: a * (0.38 + h2 * 0.55), tilt: h3 * Math.PI,
      speed: (0.45 + h4 * 0.7) * (i % 3 === 0 ? -1 : 1),
      phase: (i / n) * Math.PI * 2 + h2 * 2, size: 0.8 + h1 * 0.4,
    };
  });
}

const calm = () =>
  typeof window !== "undefined" &&
  (document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);

export const FinAgentLogo = forwardRef<FinAgentLogoHandle, Props>(function FinAgentLogo(
  { size, variant = "mark", intro = false, autoAnalyze = false, clickToAnalyze = false, hoverAnalyze = false, analyzeDuration = 3.1, assemblyDuration = 2.2, className = "", label, onStatus },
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
    // "full" reserva espaço para a rede externa, o astrolábio e os fluxos de dados; "mark" deixa folga para o brilho
    const shieldR = full ? size * 0.3 : size * 0.45;
    const coreR = shieldR * 0.58;
    const k = shieldR / 186; // escala das medidas em pixels do desenho original
    const tiny = size < 40;
    const small = coreR < 40; // núcleo pequeno: menos neurônios e sem anéis finos
    const voxels = buildVoxels(full ? 12 : tiny ? 6 : 8);
    const net = full ? buildNetwork() : null;
    const neurons = tiny ? null : buildNeurons(small);
    const streams = full
      ? Array.from({ length: 36 }, (_, i) => ({ angle: (i / 36) * Math.PI * 2, dist: 1.08 + (i % 5) * 0.13, len: (10 + (i % 4) * 9) * k, speed: (i % 2 ? -1 : 1) * (0.14 + (i % 4) * 0.05), phase: i * 0.9 }))
      : [];
    const bits = full
      ? Array.from({ length: 28 }, (_, i) => ({ nx: ((i * 73) % 100) / 50 - 1, size: (1.1 + (i % 3) * 0.7) * Math.max(0.7, k), speed: 0.12 + (i % 5) * 0.04, phase: i * 1.15 }))
      : [];

    const st = {
      assembling: false, assemblyStart: 0,
      processing: false, processStart: 0,
      energy: 0, voice: 0.3,
      pendingAnalyze: false,
      ripples: [] as Array<{ start: number; dur: number; max: number }>,
      pulses: [] as Array<{ edge: number; start: number; dur: number; reverse: boolean; w: number }>,
    };

    /* ---------- desenho ---------- */

    function hexPath(r: number) {
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
    }

    function spark(x: number, y: number, r: number, w = 0.85) {
      c.beginPath();
      c.moveTo(x, y - r);
      c.quadraticCurveTo(x, y, x + r * w, y);
      c.quadraticCurveTo(x, y, x, y + r);
      c.quadraticCurveTo(x, y, x - r * w, y);
      c.quadraticCurveTo(x, y, x, y - r);
      c.fill();
    }

    function burst(now: number, reverse: boolean) {
      if (!net) return;
      net.edges.forEach((e, i) => {
        const step = reverse ? 3 - e.span : e.span;
        st.pulses.push({ edge: i, start: now + step * 0.16 + (i % 4) * 0.04, dur: 0.44 + (i % 3) * 0.08, reverse, w: e.w });
      });
    }

    function background(now: number) {
      const e = st.energy, p = palette(e), R = shieldR;
      const auraR = Math.min(R * (1.85 + e * 0.3), size / 2); // sem passar da borda do canvas (evita a quina quadrada)
      const g = c.createRadialGradient(cx, cy, R * 0.1, cx, cy, auraR);
      g.addColorStop(0, rgba(p.primary, 0.28 + e * 0.18));
      g.addColorStop(0.48, rgba(p.accent, 0.15));
      g.addColorStop(1, "rgba(2,4,9,0)");
      c.fillStyle = g;
      c.beginPath(); c.arc(cx, cy, auraR, 0, Math.PI * 2); c.fill();

      // Partículas quânticas subindo em profundidade
      for (const b of bits) {
        const py = ((now * b.speed + b.phase) % 2) - 1;
        const fade = Math.sin(((py + 1) / 2) * Math.PI);
        c.fillStyle = rgba(p.accent, 0.28 * fade * (1 + e * 0.55));
        c.beginPath(); c.arc(cx + b.nx * R * 1.55, cy + py * R * 1.45, b.size, 0, Math.PI * 2); c.fill();
      }

      network(now, p);

      // Grade hexagonal de telemetria e astrolábio graduado
      c.save();
      c.translate(cx, cy);
      c.strokeStyle = rgba(p.primary, 0.12 + e * 0.08);
      c.lineWidth = 1;
      for (let r = 1; r <= 3; r++) {
        hexPath(R * (0.98 + r * 0.23)); c.stroke();
      }
      const ar = R * 1.13;
      for (let i = 0; i < 60; i++) {
        const a = (i * Math.PI) / 30, major = i % 5 === 0, len = (major ? 7 : 3.5) * Math.max(0.6, k);
        c.strokeStyle = rgba(p.accent, major ? 0.34 : 0.15);
        c.lineWidth = major ? 1.2 : 0.8;
        c.beginPath(); c.moveTo(Math.cos(a) * ar, Math.sin(a) * ar); c.lineTo(Math.cos(a) * (ar + len), Math.sin(a) * (ar + len)); c.stroke();
      }
      c.restore();

      // Fluxos de dados
      for (const s of streams) {
        // Fluxo radial (de dentro para fora), sem girar em volta do logo
        const a = s.angle;
        const r1 = R * s.dist + Math.sin(now * (2.2 + e * 2) + s.phase) * (5 + e * 6) * k, r2 = r1 + s.len;
        c.strokeStyle = rgba(p.accent, 0.16 + 0.26 * Math.sin(now * 3 + s.phase));
        c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); c.stroke();
      }
    }

    function network(now: number, p: Pal) {
      if (!net) return;
      const e = st.energy, R = shieldR;
      const act = st.processing ? 0.94 : 0.3;
      const pts = net.nodes.map((n) => {
        const dir = n.layer % 2 ? -1 : 1;
        const breath = 1 + Math.sin(now * 2.5 + n.phase) * (0.022 + e * 0.032);
        const a = n.angle + Math.sin(now * 0.6 + n.layer) * 0.02 * dir;
        return { x: cx + Math.cos(a) * R * n.rf * breath, y: cy + Math.sin(a) * R * n.rf * breath, size: Math.max(1, n.size * k * 1.2) * (1 + e * 0.28), phase: n.phase };
      });
      for (const ed of net.edges) {
        const A = pts[ed.from], B = pts[ed.to];
        const wave = 0.5 + 0.5 * Math.sin(now * 3.4 + ed.phase);
        c.strokeStyle = rgba(p.primary, (0.08 + act * 0.25 * ed.w) * (0.65 + 0.35 * wave));
        c.lineWidth = (0.75 + e * 0.75) * ed.w;
        c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke();
      }
      // Impulsos elétricos em cascata pelas sinapses
      for (let i = st.pulses.length - 1; i >= 0; i--) {
        const pu = st.pulses[i];
        const t = (now - pu.start) / pu.dur;
        if (t < 0) continue;
        if (t >= 1) { st.pulses.splice(i, 1); continue; }
        const ed = net.edges[pu.edge];
        const A = pts[pu.reverse ? ed.to : ed.from], B = pts[pu.reverse ? ed.from : ed.to];
        const q = easeInOutCubic(t), tq = Math.max(0, q - 0.28);
        const px = lerp(A.x, B.x, q), py = lerp(A.y, B.y, q), tx = lerp(A.x, B.x, tq), ty = lerp(A.y, B.y, tq);
        const g = c.createLinearGradient(tx, ty, px, py);
        g.addColorStop(0, rgba(p.primary, 0)); g.addColorStop(1, rgba(p.bright, 0.96 * pu.w));
        c.strokeStyle = g; c.lineWidth = Math.max(1, 2.4 * pu.w * k * 1.2);
        c.beginPath(); c.moveTo(tx, ty); c.lineTo(px, py); c.stroke();
        c.save();
        c.fillStyle = "#ffffff"; c.shadowColor = rgba(p.accent, 0.95); c.shadowBlur = 10;
        c.beginPath(); c.arc(px, py, Math.max(1, 2.3 * pu.w * k * 1.2), 0, Math.PI * 2); c.fill();
        c.restore();
      }
      for (const n of pts) {
        const pl = 0.5 + 0.5 * Math.sin(now * 3.8 + n.phase);
        c.fillStyle = rgba(p.accent, 0.35 + pl * 0.45 + e * 0.2);
        c.beginPath(); c.arc(n.x, n.y, n.size, 0, Math.PI * 2); c.fill();
      }
    }

    function shield(now: number) {
      const e = st.energy, p = palette(e), R = shieldR, inner = R * 0.72;
      c.save();
      c.translate(cx, cy);

      c.save();
      c.shadowColor = rgba(p.primary, 0.42 + e * 0.28);
      c.shadowBlur = full ? R * 0.24 : R * 0.12;
      hexPath(R);
      c.arc(0, 0, inner, 0, Math.PI * 2, true);
      const g = c.createLinearGradient(-R, -R, R, R);
      g.addColorStop(0, "#1e3a6e"); g.addColorStop(0.35, "#0d1b38"); g.addColorStop(0.7, "#162d59"); g.addColorStop(1, "#081126");
      c.fillStyle = g;
      c.fill("evenodd");
      c.restore();

      hexPath(R);
      c.strokeStyle = rgba(p.bright, 0.65 + e * 0.25);
      c.lineWidth = Math.max(1, R * 0.018);
      c.stroke();

      // Trilhas de circuito impresso com nós nos 6 vértices
      if (!tiny) {
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 - Math.PI / 2;
          c.strokeStyle = rgba(p.accent, 0.35 + e * 0.35);
          c.lineWidth = Math.max(0.8, 1.3 * Math.min(1, k * 1.6));
          c.beginPath();
          c.moveTo(Math.cos(a) * (inner + R * 0.04), Math.sin(a) * (inner + R * 0.04));
          c.lineTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9);
          c.stroke();
          c.fillStyle = rgba(p.bright, 0.85);
          c.beginPath(); c.arc(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, Math.max(1, R * 0.02), 0, Math.PI * 2); c.fill();
        }
      }

      // Aro óptico interno
      c.beginPath(); c.arc(0, 0, inner, 0, Math.PI * 2);
      c.strokeStyle = rgba(p.accent, 0.72 + e * 0.22);
      c.lineWidth = Math.max(1, R * 0.02);
      c.stroke();

      // Arcos de radar fixos ao redor da abertura, que só pulsam de brilho
      c.save();
      c.strokeStyle = rgba(p.bright, 0.4 + 0.2 * Math.sin(now * 2.4) + e * 0.3);
      c.lineWidth = Math.max(1, R * 0.015);
      for (let i = 0; i < 3; i++) {
        const a0 = (i * Math.PI * 2) / 3;
        c.beginPath(); c.arc(0, 0, inner * 0.93, a0, a0 + Math.PI * 0.38); c.stroke();
      }
      c.restore();
      c.restore();
    }

    function voxel(x: number, y: number, s: number, alpha: number, shade: number, p: Pal) {
      const h = s * 0.56, d = s * 0.66;
      c.save();
      c.translate(x, y);
      c.globalAlpha = clamp(alpha, 0, 1);
      c.beginPath(); c.moveTo(0, -h); c.lineTo(s, 0); c.lineTo(0, h); c.lineTo(-s, 0); c.closePath();
      c.fillStyle = rgba(p.bright, 0.76 * shade); c.fill();
      c.beginPath(); c.moveTo(-s, 0); c.lineTo(0, h); c.lineTo(0, h + d); c.lineTo(-s, d); c.closePath();
      c.fillStyle = rgba(p.primary, 0.62 * shade); c.fill();
      c.beginPath(); c.moveTo(s, 0); c.lineTo(0, h); c.lineTo(0, h + d); c.lineTo(s, d); c.closePath();
      c.fillStyle = rgba(p.deep, 0.88 * shade); c.fill();
      if (s > 2.5) {
        c.strokeStyle = rgba(p.accent, 0.6); c.lineWidth = 0.85;
        c.beginPath(); c.moveTo(0, -h); c.lineTo(s, 0); c.lineTo(0, h); c.lineTo(-s, 0); c.closePath(); c.stroke();
      }
      c.restore();
    }

    function assembly(progress: number) {
      const p = palette(0), R = coreR;
      const aura = c.createRadialGradient(cx, cy, R * 0.08, cx, cy, R * 1.25);
      aura.addColorStop(0, rgba(p.primary, 0.32 * progress));
      aura.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = aura;
      c.beginPath(); c.arc(cx, cy, R * 1.25, 0, Math.PI * 2); c.fill();

      // Cubos chegam até ~80% do tempo; nos 35% finais o núcleo surge enquanto eles se dissolvem nele
      const fadeOut = 1 - smooth(0.7, 1, progress);
      for (const v of voxels) {
        const lt = clamp((progress - v.delay * 0.55) / 0.45, 0, 1);
        if (lt <= 0) continue;
        const draw = (t: number, a: number) => {
          const e = easeOutQuint(t);
          // "respiração" amortecida ao encaixar: cresce um pouco e assenta, sem tranco
          const settle = t > 0.6 ? Math.sin((t - 0.6) / 0.4 * Math.PI) * 0.07 * (1 - t) * 2.5 : 0;
          const sz = R * v.sf * lerp(v.s0, 1, easeOutCubic(t)) * 1.12 * (1 + settle);
          voxel(cx + bez(v.ox, v.qx, v.nx, e) * R, cy + bez(v.oy, v.qy, v.ny, e) * R, sz, a, v.shade, p);
        };
        // Rastro: duas cópias atrás enquanto o cubo ainda está em movimento rápido
        if (lt < 0.8) {
          const k = 1 - lt / 0.8;
          draw(Math.max(0, lt - 0.07), 0.22 * k * fadeOut);
          draw(Math.max(0, lt - 0.035), 0.4 * k * fadeOut);
        }
        draw(lt, smooth(0, 0.3, lt) * 0.96 * (0.15 + 0.85 * fadeOut));
      }

      if (progress < 0.95) {
        c.save();
        c.strokeStyle = rgba(p.accent, (1 - progress) * 0.85);
        c.lineWidth = full ? 2 : 1;
        c.shadowColor = "#38bdf8"; c.shadowBlur = full ? 14 : 5;
        c.beginPath(); c.arc(cx, cy, lerp(R * 0.05, R * 1.05, easeOutCubic(progress)), 0, Math.PI * 2); c.stroke();
        c.restore();
      }
    }

    /** Rede de neurônios-elétrons; "back" desenha sinapses e neurônios atrás do visor, "front" os que passam na frente. */
    function neuralCloud(R: number, p: Pal, now: number, layer: "back" | "front") {
      if (!neurons) return;
      const e = st.energy;
      const pts = neurons.map((n) => {
        const th = n.phase + now * n.speed * (1 + e * 2.2);
        const x = Math.cos(th) * n.a * R, y = Math.sin(th) * n.b * R;
        return { x: x * Math.cos(n.tilt) - y * Math.sin(n.tilt), y: x * Math.sin(n.tilt) + y * Math.cos(n.tilt), z: Math.sin(th), size: n.size, ph: n.phase };
      });
      if (layer === "back") {
        // Sinapses entre vizinhos próximos: surgem e somem conforme os neurônios se movem
        const maxD = R * (small ? 0.62 : 0.46);
        c.save();
        c.lineWidth = Math.max(0.6, (0.9 + e * 0.85) * Math.min(1, R / 60));
        for (let i = 0; i < pts.length; i++)
          for (let j = i + 1; j < pts.length; j++) {
            const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
            if (d >= maxD) continue;
            const k2 = 1 - d / maxD;
            c.strokeStyle = rgba(p.accent, k2 * (0.45 + e * 0.35));
            c.beginPath(); c.moveTo(pts[i].x, pts[i].y); c.lineTo(pts[j].x, pts[j].y); c.stroke();
            if (!small && (e > 0.25 || k2 > 0.6)) {
              const f = (now * (0.9 + e * 1.4) + pts[i].ph + pts[j].ph) % 1;
              c.fillStyle = rgba([255, 255, 255], k2);
              c.beginPath(); c.arc(lerp(pts[i].x, pts[j].x, f), lerp(pts[i].y, pts[j].y, f), Math.max(0.6, R * 0.014) * (1 + e * 0.5), 0, Math.PI * 2); c.fill();
            }
          }
        c.restore();
      }
      for (const n of pts) {
        if ((n.z < 0) !== (layer === "back")) continue;
        const depth = 0.75 + 0.25 * (n.z + 1) / 2; // menor quando passa por trás do visor
        const sz = Math.max(1, R * 0.05) * n.size * (1 + e * 0.35) * depth;
        const gr = sz * (2.6 + e * 1.4 + Math.sin(now * 4.5 + n.ph) * 0.4);
        const h = c.createRadialGradient(n.x, n.y, 0, n.x, n.y, gr);
        h.addColorStop(0, rgba(p.bright, 0.95)); h.addColorStop(0.4, rgba(p.accent, 0.58)); h.addColorStop(1, rgba(p.primary, 0));
        c.fillStyle = h;
        c.beginPath(); c.arc(n.x, n.y, gr, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#ffffff";
        c.beginPath(); c.arc(n.x, n.y, Math.max(0.7, sz * 0.62), 0, Math.PI * 2); c.fill();
      }
    }

    function visor(R: number, p: Pal, now: number) {
      const e = st.energy, vr = R * 0.51;

      if (!tiny) {
        // Anéis da íris, fixos; só respiram de brilho
        c.save();
        c.strokeStyle = rgba(p.accent, 0.6 + 0.2 * Math.sin(now * 3) + e * 0.2); c.lineWidth = Math.max(1, R * 0.02);
        c.setLineDash([vr * 0.42, vr * 0.22]);
        c.beginPath(); c.arc(0, 0, vr * 1.15, 0, Math.PI * 2); c.stroke();
        c.restore();
        if (!small) {
          c.save();
          c.strokeStyle = rgba(p.bright, 0.35 + 0.15 * Math.sin(now * 3 + 1.5)); c.lineWidth = Math.max(0.8, R * 0.012);
          c.setLineDash([vr * 0.14, vr * 0.18]);
          c.beginPath(); c.arc(0, 0, vr * 1.07, 0, Math.PI * 2); c.stroke();
          c.restore();
        }
      }

      // Lente escura volumétrica
      const lg = c.createRadialGradient(-vr * 0.34, -vr * 0.34, vr * 0.04, 0, 0, vr);
      lg.addColorStop(0, rgba(p.bright, 0.42)); lg.addColorStop(0.28, rgba(p.primary, 0.34));
      lg.addColorStop(0.68, "rgba(6,13,34,0.94)"); lg.addColorStop(1, "rgba(2,5,14,0.99)");
      c.save();
      c.shadowColor = rgba(p.accent, 0.78); c.shadowBlur = R * 0.22;
      c.beginPath(); c.arc(0, 0, vr, 0, Math.PI * 2); c.fillStyle = lg; c.fill();
      c.restore();

      c.save();
      c.beginPath(); c.arc(0, 0, vr, 0, Math.PI * 2); c.clip();
      if (!small) {
        c.strokeStyle = rgba(p.accent, 0.22 + e * 0.14); c.lineWidth = 0.9;
        c.beginPath(); c.ellipse(0, -vr * 0.42, vr * 0.9, vr * 0.18, 0, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.ellipse(0, vr * 0.42, vr * 0.9, vr * 0.18, 0, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.ellipse(0, 0, vr * 0.48, vr, 0, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = rgba(p.accent, 0.26);
        c.beginPath(); c.arc(0, 0, vr * 0.84, 0, Math.PI * 2); c.stroke();
      }
      const sh = c.createRadialGradient(0, 0, vr * 0.58, 0, 0, vr);
      sh.addColorStop(0, "rgba(2,6,23,0)"); sh.addColorStop(0.75, "rgba(2,6,23,0.45)"); sh.addColorStop(1, "rgba(1,3,12,0.88)");
      c.fillStyle = sh; c.fillRect(-vr, -vr, vr * 2, vr * 2);

      // Centelha dupla de IA no topo do visor
      if (!tiny) {
        const sy = -vr * 0.56, sr = vr * 0.14 * (1 + Math.sin(now * 4) * 0.08);
        c.save();
        c.fillStyle = "#ffffff"; c.shadowColor = rgba(p.accent, 0.95); c.shadowBlur = small ? 4 : 10;
        spark(0, sy, sr);
        if (!small) spark(sr * 1.15, sy - sr * 0.55, sr * 0.45, 1);
        c.restore();
      }

      // Espectro de voz de 11 bandas (5 nos tamanhos pequenos)
      const n = small ? 5 : 11;
      const bw = Math.max(1.2, vr * (small ? 0.11 : 0.062)), gap = vr * (small ? 0.09 : 0.055);
      const x0 = -(n * bw + (n - 1) * gap) / 2, mid = (n - 1) / 2;
      for (let i = 0; i < n; i++) {
        const env = 1 - Math.pow(Math.abs(i - mid) / mid, 1.7) * 0.62;
        const wave = 0.35 + 0.65 * Math.abs(Math.sin(now * (4.8 + i * 0.55) + i * 0.9));
        const bh = vr * (0.14 + 0.58 * env * wave * st.voice);
        const bx = x0 + i * (bw + gap), by = -bh / 2 + vr * 0.05;
        const bg = c.createLinearGradient(0, by, 0, by + bh);
        bg.addColorStop(0, rgba(p.bright, 0.98)); bg.addColorStop(0.5, rgba(p.accent, 0.95)); bg.addColorStop(1, rgba(p.primary, 0.85));
        c.fillStyle = bg;
        c.beginPath();
        if (c.roundRect) c.roundRect(bx, by, bw, bh, bw / 2); else c.rect(bx, by, bw, bh);
        c.fill();
      }

      // Assinatura "FIN·AI" na base do visor, só quando fica legível sem encostar nas barras
      if (vr >= 24) {
        const fs = Math.max(7, vr * 0.16);
        c.font = `500 ${fs.toFixed(1)}px "JetBrains Mono", monospace`;
        c.textAlign = "center"; c.textBaseline = "middle";
        c.fillStyle = rgba(p.bright, 0.9);
        c.fillText("FIN·AI", 0, vr * 0.68);
      }

      // Reflexo especular de cúpula de vidro e luz de borda
      const dh = c.createRadialGradient(-vr * 0.36, -vr * 0.38, vr * 0.02, -vr * 0.28, -vr * 0.28, vr * 0.62);
      dh.addColorStop(0, "rgba(255,255,255,0.44)"); dh.addColorStop(0.45, rgba(p.bright, 0.12)); dh.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = dh; c.fillRect(-vr, -vr, vr * 2, vr * 2);
      if (!tiny) {
        c.strokeStyle = rgba(p.accent, 0.45); c.lineWidth = Math.max(0.8, R * 0.012);
        c.beginPath(); c.arc(0, 0, vr * 0.94, Math.PI * 0.18, Math.PI * 0.82); c.stroke();
      }
      c.restore();

      // Aro chanfrado luminoso
      const bz = c.createLinearGradient(-vr, -vr, vr, vr);
      bz.addColorStop(0, "#ffffff"); bz.addColorStop(0.35, rgba(p.bright, 0.95)); bz.addColorStop(0.7, rgba(p.accent, 0.85)); bz.addColorStop(1, rgba(p.primary, 0.9));
      c.beginPath(); c.arc(0, 0, vr, 0, Math.PI * 2);
      c.strokeStyle = bz; c.lineWidth = Math.max(1, R * 0.026); c.stroke();
    }

    function core(now: number) {
      const e = st.energy, p = palette(e), R = coreR;
      c.save();
      c.translate(cx, cy);

      const halo = c.createRadialGradient(0, 0, R * 0.15, 0, 0, R * 1.28);
      halo.addColorStop(0, rgba(p.primary, 0.38 + e * 0.22)); halo.addColorStop(0.65, rgba(p.accent, 0.16)); halo.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = halo;
      c.beginPath(); c.arc(0, 0, R * 1.28, 0, Math.PI * 2); c.fill();

      // Esfera holográfica 3D
      const sr = R * 0.96;
      const sg = c.createRadialGradient(-sr * 0.32, -sr * 0.32, sr * 0.06, 0, 0, sr);
      sg.addColorStop(0, rgba(p.bright, 0.42)); sg.addColorStop(0.35, rgba(p.primary, 0.26)); sg.addColorStop(0.78, rgba(p.deep, 0.68)); sg.addColorStop(1, "rgba(3,7,18,0.92)");
      c.save();
      c.shadowColor = rgba(p.accent, 0.48 + e * 0.25); c.shadowBlur = R * 0.22;
      c.beginPath(); c.arc(0, 0, sr, 0, Math.PI * 2); c.fillStyle = sg; c.fill();
      c.restore();

      c.save();
      c.beginPath(); c.arc(0, 0, sr, 0, Math.PI * 2); c.clip();
      if (!tiny) {
        c.strokeStyle = rgba(p.accent, 0.16 + e * 0.1); c.lineWidth = small ? 0.6 : 0.95;
        for (const o of [-0.52, 0, 0.52]) {
          const ly = o * sr, rx = Math.sqrt(Math.max(0, sr * sr - ly * ly));
          c.beginPath(); c.ellipse(0, ly, rx, rx * 0.22, 0, 0, Math.PI * 2); c.stroke();
        }
        for (const s of [0.35, 0.72]) { c.beginPath(); c.ellipse(0, 0, sr * s, sr, 0, 0, Math.PI * 2); c.stroke(); }
      }
      const gl = c.createRadialGradient(-sr * 0.36, -sr * 0.38, sr * 0.02, -sr * 0.3, -sr * 0.3, sr * 0.58);
      gl.addColorStop(0, "rgba(255,255,255,0.34)"); gl.addColorStop(0.55, rgba(p.bright, 0.08)); gl.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = gl; c.fillRect(-sr, -sr, sr * 2, sr * 2);
      const rs = c.createRadialGradient(0, 0, sr * 0.68, 0, 0, sr);
      rs.addColorStop(0, "rgba(2,6,23,0)"); rs.addColorStop(1, "rgba(2,6,23,0.72)");
      c.fillStyle = rs; c.fillRect(-sr, -sr, sr * 2, sr * 2);
      c.restore();

      c.beginPath(); c.arc(0, 0, sr, 0, Math.PI * 2);
      c.strokeStyle = rgba(p.bright, 0.58 + e * 0.22); c.lineWidth = Math.max(1, R * 0.018); c.stroke();

      neuralCloud(R, p, now, "back");
      visor(R, p, now);
      neuralCloud(R, p, now, "front");
      c.restore();
    }

    function ripples(now: number) {
      for (let i = st.ripples.length - 1; i >= 0; i--) {
        const r = st.ripples[i];
        const t = (now - r.start) / r.dur;
        if (t >= 1) { st.ripples.splice(i, 1); continue; }
        c.save();
        c.strokeStyle = rgba([56, 189, 248], (1 - t) * 0.58);
        c.lineWidth = Math.max(1, (1 - t) * (full ? 3.2 : 1.6));
        c.beginPath(); c.arc(cx, cy, lerp(coreR * 0.65, r.max, easeOutCubic(t)), 0, Math.PI * 2); c.stroke();
        c.restore();
      }
    }

    /* ---------- ciclo ---------- */

    const sec = () => performance.now() / 1000;
    let raf = 0, running = false, visible = true, lastFrame = 0, lastStatus = "";
    // Em repouso o balanço é sutil: 12 quadros/s bastam, e nada se mexe até a página terminar de carregar
    const idleInterval = full ? 1 / 30 : 1 / 12;
    const settled = () => document.readyState === "complete" && performance.now() > 4000;
    let wake = 0;
    const idleWake = () => { if (!wake) wake = window.setTimeout(() => { wake = 0; schedule(); }, 1000); };

    function frame(ms: number) {
      raf = 0;
      const now = ms / 1000;
      const busy = st.assembling || st.processing || st.ripples.length > 0 || st.pulses.length > 0;
      if (!busy && (!settled() || now - lastFrame < idleInterval)) { if (settled()) schedule(); else idleWake(); return; }
      lastFrame = now;
      let prog = 1;
      if (st.assembling) {
        prog = clamp((now - st.assemblyStart) / assemblyDuration, 0, 1);
        if (prog >= 1) { st.assembling = false; if (st.pendingAnalyze) { st.pendingAnalyze = false; startAnalyze(now); } }
      }
      if (st.processing) {
        // Sem giro: só a energia (brilho e velocidade dos neurônios) e a voz sobem e descem
        const t = clamp((now - st.processStart) / analyzeDuration, 0, 1);
        st.energy = t < 0.2 ? easeOutCubic(t / 0.2) : t < 0.78 ? 1 : 1 - easeInOutCubic((t - 0.78) / 0.22);
        st.voice = lerp(0.32, 1, Math.sin(t * Math.PI));
        if (t >= 1) Object.assign(st, { processing: false, energy: 0, voice: 0.32 });
      } else {
        st.voice = 0.28 + Math.sin(now * 2.1) * 0.08;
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
      if (st.assembling) {
        assembly(prog);
        // Transição cruzada: o núcleo aparece por baixo dos cubos, sem corte seco no fim
        const k = smooth(0.62, 1, prog);
        if (k > 0) { c.save(); c.globalAlpha = k; core(now); c.restore(); }
      } else core(now);
    }

    function schedule() {
      if (running && visible && !raf) raf = requestAnimationFrame(frame);
    }

    function startAnalyze(now = sec()) {
      st.assembling = false;
      st.processing = true;
      st.processStart = now;
      // Cascata: ida, volta e ida de novo, proporcionais à duração da consulta
      const f = analyzeDuration / 3.1;
      burst(now, false); burst(now + 0.85 * f, true); burst(now + 1.55 * f, false);
      st.ripples.push({ start: now, dur: Math.min(1.55, analyzeDuration * 0.6), max: full ? shieldR * 1.72 : shieldR * 1.05 });
      schedule();
    }

    function startAssembly(now = sec()) {
      Object.assign(st, { assembling: true, assemblyStart: now, processing: false, energy: 0 });
      st.ripples.push({ start: now, dur: 1.2, max: full ? shieldR * 1.4 : shieldR });
      schedule();
    }

    const still = () => { st.energy = 0; st.voice = 0.45; paint(0.35); };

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
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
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
    // A fonte da assinatura "FIN·AI" carrega depois: redesenha quando estiver pronta.
    let disposed = false;
    document.fonts?.ready.then(() => { if (!disposed && !running) still(); });

    const onClick = () => clickToAnalyze && !st.processing && api.current.analyze();
    const onEnter = (ev: PointerEvent) => hoverAnalyze && ev.pointerType === "mouse" && !st.processing && !st.assembling && api.current.analyze();
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("pointerenter", onEnter);

    return () => {
      window.clearTimeout(wake);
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
