"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/**
 * Logo interativo do FinAgent AI: escudo hexagonal duplo com arcos de radar, núcleo hexagonal
 * holográfico com visor, equalizador de voz, centelha de IA e a sigla "AI".
 * Ao "consultar", o agente faz um ciclo de inferência em três fases, sem girar o núcleo:
 *  1. Contexto: sinais financeiros (R$, %, CDI, IPCA, Selic...) espiralam até o núcleo, com feixes de atenção.
 *  2. Raciocínio: o visor se recolhe, surgem os três pontos de "pensando" e uma varredura percorre o mostrador.
 *  3. Resposta: o equalizador fala, a centelha acende e uma onda ciano sai do núcleo.
 * Na primeira vez que aparece, o núcleo nasce de uma rede neural: os neurônios chegam, as sinapses se ligam,
 * um sinal atravessa as camadas e a rede se condensa no hexágono.
 *
 * - variant "full": com aura, grade hexagonal de telemetria e feixes de dados (vitrines grandes).
 * - variant "mark": versão enxuta para botões, títulos e cabeçalhos.
 * Com movimento reduzido (sistema ou botão de pausa do site), desenha só a forma final.
 * Fora da tela ou com a aba oculta, a animação para.
 */

export type FinAgentLogoHandle = { analyze: () => void; assemble: (thenAnalyze?: boolean) => void };
export type FinAgentStatus = "assembling" | "reading" | "thinking" | "answering" | "idle";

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

/** Índigo/ciano em repouso → violeta/ciano-claro quando o agente está pensando. */
function palette(k: number) {
  return {
    primary: mix([129, 140, 248], [196, 181, 253], k),
    bright: mix([34, 211, 238], [165, 243, 252], k),
    deep: mix([30, 27, 75], [49, 20, 110], k),
    accent: mix([167, 139, 250], [232, 121, 249], k),
  };
}
type Pal = ReturnType<typeof palette>;

// Sinais financeiros que o agente "lê" na fase de contexto
const TOKENS = ["R$", "%", "CDI", "IPCA", "Selic", "B3", "BTC", "IR"];
/** Janela suave: 0 fora de [a, b], 1 no meio, rampas de largura f. */
const win = (t: number, a: number, b: number, f = 0.06) => clamp((t - a) / f, 0, 1) * clamp((b - t) / f, 0, 1);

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
      t: -1, think: 0, radarA: 0, lastNow: 0, voice: 0.25, answered: false,
      pendingAnalyze: false,
      ripples: [] as Array<{ start: number; dur: number; max: number; kind: "answer" | "boot" }>,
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
      const p = palette(st.think);
      const auraR = shieldR * (1.7 + st.think * 0.2);
      const g = c.createRadialGradient(cx, cy, shieldR * 0.12, cx, cy, auraR);
      g.addColorStop(0, rgba(p.primary, 0.22 + st.think * 0.15));
      g.addColorStop(0.5, rgba(p.accent, 0.1));
      g.addColorStop(1, "rgba(2,4,10,0)");
      c.fillStyle = g;
      c.beginPath(); c.arc(cx, cy, auraR, 0, Math.PI * 2); c.fill();

      c.save();
      c.translate(cx, cy);
      c.rotate(now * 0.03);
      c.strokeStyle = rgba(p.primary, 0.13 + st.think * 0.06);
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
      const R = shieldR, p = palette(st.think);
      c.save();
      c.translate(cx, cy);

      // Três arcos de radar com nós sensores
      c.save();
      c.rotate(st.radarA);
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
      c.shadowColor = rgba(p.primary, 0.5 + st.think * 0.25);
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
      fg.addColorStop(0, "#3730a3");
      fg.addColorStop(0.35, "#1e1b4b");
      fg.addColorStop(0.65, "#312e81");
      fg.addColorStop(1, "#172554");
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
          // Na leitura de contexto, pulsos de dados correm pelos conectores em direção ao núcleo
          const rd = st.t >= 0 ? win(st.t, 0, 0.4) : 0;
          if (rd > 0) {
            const f = (now * 1.6 + i / 6) % 1;
            const rr2 = lerp(R * 0.9, R * 0.62, f);
            c.save();
            c.fillStyle = rgba(p.bright, rd * (1 - f * 0.4));
            c.shadowColor = rgba(p.bright, 0.9); c.shadowBlur = R * 0.08;
            c.beginPath(); c.arc(Math.cos(a) * rr2, Math.sin(a) * rr2, Math.max(1.2, R * 0.02), 0, Math.PI * 2); c.fill();
            c.restore();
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

    function avatar(R: number, p: Pal, now: number) {
      const thinkW = st.t >= 0 ? win(st.t, 0.32, 0.68) : 0;
      const answerW = st.t >= 0 ? win(st.t, 0.64, 1.02) : 0;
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
        const wave = Math.abs(Math.sin(now * (4.2 + st.voice * 5) + i * 1.15));
        const bh = (R * 0.09 + wave * R * (0.28 + st.voice * 0.24) * env) * (1 - thinkW * 0.82);
        const bx = x0 + i * gap - bw / 2, by = -bh / 2;
        const g = c.createLinearGradient(0, by, 0, by + bh);
        g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, rgba(p.bright, 0.95)); g.addColorStop(1, rgba(p.primary, 0.85));
        c.fillStyle = g;
        c.beginPath();
        if (c.roundRect) c.roundRect(bx, by, bw, bh, bw / 2); else c.rect(bx, by, bw, bh);
        c.fill();
      }
      c.restore();

      // "Pensando": três pontos que acendem em sequência sobre o equalizador recolhido
      if (thinkW > 0.02) {
        const dr = Math.max(1.2, R * 0.05), sp = R * 0.17;
        c.save();
        c.shadowColor = rgba(p.bright, 0.9); c.shadowBlur = R * 0.1;
        for (let i = 0; i < 3; i++) {
          const ph = (Math.sin(now * 7 - i * 1.1) + 1) / 2;
          c.fillStyle = rgba(i === 1 ? p.accent : p.bright, thinkW * (0.35 + ph * 0.65));
          c.beginPath(); c.arc((i - 1) * sp, -ph * R * 0.05 * thinkW, dr * (0.8 + ph * 0.35), 0, Math.PI * 2); c.fill();
        }
        c.restore();
        // Varredura de raciocínio entre o visor e o mostrador
        if (!tiny) {
          const sa = now * 5.2, sr = R * 0.61;
          c.save();
          c.lineCap = "round";
          c.lineWidth = Math.max(1.2, R * 0.03);
          for (let k = 0; k < 6; k++) {
            c.strokeStyle = rgba(p.accent, thinkW * (0.9 - k * 0.14));
            c.beginPath(); c.arc(0, 0, sr, sa - (k + 1) * 0.16, sa - k * 0.16); c.stroke();
          }
          c.restore();
        }
      }

      // Visor (lente) superior e inferior
      const vr = R * 0.48;
      c.strokeStyle = rgba(p.bright, 0.88); c.lineWidth = Math.max(1, R * 0.024);
      c.beginPath(); c.arc(0, 0, vr, -Math.PI * 0.78, -Math.PI * 0.22); c.stroke();
      c.beginPath(); c.arc(0, 0, vr, Math.PI * 0.22, Math.PI * 0.78); c.stroke();

      if (!detailed) return;
      // Centelha de IA
      // Simétrica ao selo "AI": entre o arco superior do visor e os traços do mostrador
      const ss = R * 0.07 * (1 + Math.sin(now * 4) * 0.08 + answerW * 0.7);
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
      const R = coreR, p = palette(st.think);
      c.save();
      c.translate(cx, cy);

      // Halo cognitivo: fica mais forte e violeta enquanto o agente pensa
      const halo = c.createRadialGradient(0, 0, R * 0.18, 0, 0, R * 1.25);
      halo.addColorStop(0, rgba(p.primary, 0.36 + st.think * 0.24));
      halo.addColorStop(0.7, rgba(p.accent, 0.14 + st.think * 0.12));
      halo.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = halo;
      c.beginPath(); c.arc(0, 0, R * 1.25, 0, Math.PI * 2); c.fill();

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

      avatar(R, p, now);

      if (!tiny) {
        c.save();
        hexPath(0, 0, R * 0.94); c.clip();
        c.fillStyle = rgba(p.bright, 0.05);
        const ls = Math.max(4, R * 0.055);
        for (let y = -R; y < R; y += ls) c.fillRect(-R, y, R * 2, 1.2);
        const off = Math.sin(now * 1.4) * R * 0.45;
        const sg = c.createLinearGradient(-R + off, -R, R * 0.6 + off, R);
        sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.5, rgba(p.bright, 0.22)); sg.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = sg; c.fillRect(-R, -R, R * 2, R * 2);
        c.restore();
      }
      c.restore();
    }

    /** Fase de contexto: sinais financeiros espiralam da órbita até o núcleo, com feixes de atenção. */
    const chips = full || shieldR >= 45;
    function tokens(now: number) {
      if (st.t < 0 || st.t > 0.42) return;
      const p = palette(st.think);
      const orbit = shieldR * (full ? 1.22 : 1.0);
      const fs = Math.max(9, shieldR * 0.1);
      if (chips) { c.font = `700 ${fs.toFixed(1)}px "Share Tech Mono", ui-monospace, monospace`; c.textAlign = "center"; c.textBaseline = "middle"; }
      TOKENS.forEach((label, i) => {
        const lt = clamp((st.t - i * 0.03) / 0.16, 0, 1);
        if (lt <= 0 || lt >= 1) return;
        const e = easeInOutCubic(lt);
        const ang = (i / TOKENS.length) * Math.PI * 2 - Math.PI / 2 + (1 - e) * 1.1 + now * 0.2;
        const r = lerp(orbit, coreR * 0.35, e);
        const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
        // Some ao entrar no núcleo
        const alpha = Math.min(1, lt * 5) * clamp((r - coreR * 0.35) / (coreR * 0.6), 0, 1);
        if (alpha <= 0) return;
        c.save();
        c.strokeStyle = rgba(p.bright, 0.22 * alpha);
        c.lineWidth = 1;
        c.setLineDash([2, 3]);
        c.beginPath(); c.moveTo(x, y); c.lineTo(cx, cy); c.stroke();
        c.setLineDash([]);
        if (chips) {
          const w = c.measureText(label).width + fs * 0.9, h = fs * 1.5;
          c.globalAlpha = alpha;
          c.fillStyle = "rgba(15,12,45,0.88)";
          c.strokeStyle = rgba(p.bright, 0.85);
          c.shadowColor = rgba(p.bright, 0.6); c.shadowBlur = 8;
          c.beginPath();
          if (c.roundRect) c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); else c.rect(x - w / 2, y - h / 2, w, h);
          c.fill(); c.stroke();
          c.shadowBlur = 0;
          c.fillStyle = "#e0f2fe";
          c.fillText(label, x, y + fs * 0.05);
        } else {
          c.fillStyle = rgba(i % 2 ? p.accent : p.bright, alpha);
          c.shadowColor = rgba(p.bright, 0.9); c.shadowBlur = 6;
          c.beginPath(); c.arc(x, y, Math.max(1.2, shieldR * 0.035), 0, Math.PI * 2); c.fill();
        }
        c.restore();
      });
    }

    function ripples(now: number) {
      for (let i = st.ripples.length - 1; i >= 0; i--) {
        const r = st.ripples[i];
        const t = (now - r.start) / r.dur;
        if (t >= 1) { st.ripples.splice(i, 1); continue; }
        c.save();
        c.strokeStyle = rgba(r.kind === "answer" ? [103, 232, 249] : [129, 140, 248], (1 - t) * 0.58);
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
      const dt = clamp(now - st.lastNow, 0, 0.1);
      st.lastNow = now;
      if (st.processing) {
        const t = clamp((now - st.processStart) / analyzeDuration, 0, 1);
        st.t = t;
        st.think = t < 0.12 ? easeOutCubic(t / 0.12) : t < 0.86 ? 1 : 1 - easeInOutCubic((t - 0.86) / 0.14);
        // Fala na fase de resposta; quase em silêncio enquanto pensa
        st.voice = t > 0.64 ? 0.55 + Math.sin((t - 0.64) / 0.36 * Math.PI) * 0.45 : 0.25;
        if (t > 0.66 && !st.answered) {
          st.answered = true;
          st.ripples.push({ start: now, dur: 1.1, max: full ? shieldR * 1.6 : shieldR * 1.05, kind: "answer" });
        }
        if (t >= 1) Object.assign(st, { processing: false, t: -1, think: 0, voice: 0.25 });
      } else {
        st.voice = 0.22 + Math.sin(now * 2.2) * 0.08;
      }
      st.radarA += dt * (0.35 + st.think * 1.1);
      const key: FinAgentStatus = st.assembling ? "assembling" : !st.processing ? "idle" : st.t < 0.34 ? "reading" : st.t < 0.66 ? "thinking" : "answering";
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
      else { core(now); tokens(now); }
    }

    function schedule() {
      if (running && visible && !raf) raf = requestAnimationFrame(frame);
    }

    function startAnalyze(now = sec()) {
      st.assembling = false;
      st.processing = true;
      st.processStart = now;
      st.answered = false;
      schedule();
    }

    function startAssembly(now = sec()) {
      Object.assign(st, { assembling: true, assemblyStart: now, processing: false, t: -1, think: 0 });
      st.ripples.push({ start: now, dur: 1.1, max: full ? shieldR * 1.35 : shieldR, kind: "boot" });
      schedule();
    }

    const still = () => { st.t = -1; st.think = 0; st.voice = 0.4; paint(0.35); };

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
