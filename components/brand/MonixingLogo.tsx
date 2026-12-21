"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/**
 * Logo interativo da Monixing: engrenagem metálica de 10 dentes, moeda holográfica com
 * gravação de bússola e núcleo de cristal. Ao girar, a moeda dá duas voltas, a engrenagem
 * acelera, tudo fica verde e um gráfico de alta sobe dentro da moeda.
 * Na primeira vez que aparece, a moeda pode se materializar em cubinhos.
 *
 * - variant "full": com partículas, aura e pontos cardeais (vitrines grandes).
 * - variant "mark": versão enxuta para cabeçalho, rodapé e botões.
 * Com movimento reduzido (sistema ou botão de pausa do site), desenha só a forma final.
 * Fora da tela ou com a aba oculta, a animação para.
 */

export type MonixingLogoHandle = { spin: () => void; assemble: (thenSpin?: boolean) => void };

type Props = {
  size: number;
  variant?: "full" | "mark";
  /** Materializa em cubinhos ao aparecer pela primeira vez. */
  intro?: boolean;
  /** Gira sozinho logo depois da materialização. */
  autoSpin?: boolean;
  /** Gira ao clicar (e com Enter/Espaço quando focado pelo próprio componente). */
  clickToSpin?: boolean;
  /** Gira quando o ponteiro entra. */
  hoverSpin?: boolean;
  spinDuration?: number; // segundos
  assemblyDuration?: number; // segundos
  className?: string;
  label?: string;
  /** Avisa quando muda de fase: materializando, girando ou em repouso. */
  onStatus?: (s: "assembling" | "spinning" | "idle") => void;
};

type RGB = [number, number, number];
type Voxel = { nx: number; ny: number; sizeFactor: number; delay: number; startOx: number; startOy: number; startScale: number; shade: number };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;

function palette(g: number) {
  return {
    core: mix([56, 189, 248], [16, 235, 138], g),
    bright: mix([186, 242, 255], [180, 255, 220], g),
    deep: mix([14, 72, 138], [6, 95, 65], g),
    glow: mix([34, 211, 238], [16, 185, 129], g),
  };
}
type Pal = ReturnType<typeof palette>;

// Série fixa e decorativa do gráfico de alta (não é cotação real)
const SERIES: Array<[number, number]> = [
  [0.66, 0.14], [0.63, 0.12], [0.65, 0.18], [0.58, 0.24], [0.6, 0.15], [0.53, 0.28], [0.47, 0.34], [0.5, 0.2], [0.52, 0.16], [0.44, 0.31],
  [0.38, 0.38], [0.41, 0.22], [0.36, 0.26], [0.29, 0.42], [0.32, 0.25], [0.34, 0.19], [0.25, 0.36], [0.17, 0.48], [0.21, 0.29], [0.18, 0.22],
  [0.09, 0.45], [0.02, 0.52], [0.06, 0.3], [0.03, 0.24], [-0.08, 0.56], [-0.15, 0.62], [-0.11, 0.33], [-0.14, 0.28], [-0.26, 0.68], [-0.33, 0.74],
  [-0.28, 0.41], [-0.31, 0.35], [-0.44, 0.79], [-0.52, 0.85], [-0.48, 0.46], [-0.57, 0.88], [-0.66, 0.96],
];

function buildVoxels(steps: number): Voxel[] {
  const out: Voxel[] = [];
  const step = 2 / steps;
  for (let gy = -steps / 2; gy <= steps / 2; gy++) {
    for (let gx = -steps / 2; gx <= steps / 2; gx++) {
      const nx = gx * step, ny = gy * step, dist = Math.hypot(nx, ny);
      if (dist > 0.96) continue;
      const jitter = Math.abs((Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1);
      const delay = clamp((1 - (ny + 1) * 0.5) * 0.45 + dist * 0.35 * 0.25 + jitter * 0.18, 0, 0.62);
      const angle = Math.atan2(ny, nx) + (jitter - 0.5) * 1.4;
      const sd = 1.6 + jitter * 2.2;
      out.push({ nx, ny, sizeFactor: step * 0.46, delay, startOx: Math.cos(angle) * sd, startOy: Math.sin(angle) * sd - 0.5, startScale: 0.15 + jitter * 0.35, shade: 0.75 + jitter * 0.35 });
    }
  }
  return out.sort((a, b) => a.ny + a.nx * 0.2 - (b.ny + b.nx * 0.2));
}

const calm = () =>
  typeof window !== "undefined" &&
  (document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);

export const MonixingLogo = forwardRef<MonixingLogoHandle, Props>(function MonixingLogo(
  { size, variant = "mark", intro = false, autoSpin = false, clickToSpin = false, hoverSpin = false, spinDuration = 2.35, assemblyDuration = 1.75, className = "", label, onStatus },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const statusCb = useRef(onStatus);
  statusCb.current = onStatus;
  const api = useRef<MonixingLogoHandle>({ spin: () => {}, assemble: () => {} });
  useImperativeHandle(ref, () => ({ spin: () => api.current.spin(), assemble: (thenSpin) => api.current.assemble(thenSpin) }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const full = variant === "full";
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    const cx = size / 2, cy = size / 2;
    const gearR = full ? size * 0.31 : size * 0.45;
    const coinR = gearR * 0.565;
    const voxels = buildVoxels(full ? 13 : size >= 48 ? 9 : 7);
    const particles = full
      ? Array.from({ length: 38 }, (_, i) => ({ angle: (i / 38) * Math.PI * 2, dist: 0.65 + (i % 7) * 0.16, size: 1.2 + (i % 3) * 0.8, speed: 0.15 + (i % 5) * 0.06, phase: i * 1.37 }))
      : [];

    const st = {
      assembling: false, assemblyStart: 0,
      spinning: false, spinStart: 0,
      spinAngle: 0, gearAngle: 0, greenMix: 0, chartProgress: 0, chartAlpha: 0,
      ripples: [] as Array<{ start: number; dur: number; max: number; green: boolean }>,
      pendingAutoSpin: false,
    };

    /* ---------- desenho ---------- */

    function aura(now: number) {
      const p = palette(st.greenMix);
      const r = gearR * (1.65 + st.greenMix * 0.25);
      const g = ctx!.createRadialGradient(cx, cy, gearR * 0.15, cx, cy, r);
      g.addColorStop(0, rgba(p.glow, 0.24 + st.greenMix * 0.14));
      g.addColorStop(0.55, rgba(p.deep, 0.14));
      g.addColorStop(1, "rgba(3,7,17,0)");
      ctx!.fillStyle = g;
      ctx!.beginPath(); ctx!.arc(cx, cy, r, 0, Math.PI * 2); ctx!.fill();
      ctx!.save();
      ctx!.strokeStyle = rgba(p.core, 0.08 + st.greenMix * 0.05);
      ctx!.lineWidth = 1;
      ctx!.beginPath(); ctx!.arc(cx, cy, gearR * 1.24, 0, Math.PI * 2); ctx!.stroke();
      ctx!.setLineDash([4, 8]);
      ctx!.beginPath(); ctx!.arc(cx, cy, gearR * 1.44, now * 0.08, now * 0.08 + Math.PI * 2); ctx!.stroke();
      ctx!.restore();
      for (const pt of particles) {
        const a = pt.angle + now * pt.speed * (1 + st.greenMix * 1.5);
        const rr = gearR * pt.dist + Math.sin(now * 2 + pt.phase) * 6;
        ctx!.fillStyle = rgba(p.bright, 0.22 + 0.25 * Math.sin(now * 2.5 + pt.phase));
        ctx!.beginPath(); ctx!.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, pt.size, 0, Math.PI * 2); ctx!.fill();
      }
    }

    function gear() {
      const c = ctx!;
      const R = gearR, g = st.greenMix, p = palette(g);
      const n = 10, outer = R * 0.98, root = R * 0.82, inner = R * 0.62, step = (Math.PI * 2) / n;
      const trace = () => {
        c.beginPath();
        for (let i = 0; i < n; i++) {
          const base = i * step - Math.PI / 2;
          const a0 = base - step * 0.3, a1 = base - step * 0.19, a2 = base + step * 0.19, a3 = base + step * 0.3, a4 = base + step * 0.7;
          if (i === 0) c.moveTo(Math.cos(a0) * root, Math.sin(a0) * root); else c.lineTo(Math.cos(a0) * root, Math.sin(a0) * root);
          c.lineTo(Math.cos(a1) * outer, Math.sin(a1) * outer);
          c.lineTo(Math.cos(a2) * outer, Math.sin(a2) * outer);
          c.lineTo(Math.cos(a3) * root, Math.sin(a3) * root);
          c.arc(0, 0, root, a3, a4, false);
        }
        c.closePath();
      };
      c.save();
      c.translate(cx, cy);
      c.rotate(st.gearAngle);
      c.save();
      c.shadowColor = rgba(p.glow, 0.45 + g * 0.25);
      c.shadowBlur = R * (0.24 + g * 0.08);
      c.shadowOffsetY = R * 0.04;
      trace();
      c.arc(0, 0, inner, 0, Math.PI * 2, true);
      const mg = c.createLinearGradient(-R, -R, R, R);
      const stops = g < 0.5 ? ["#456899", "#203557", "#314f7d", "#14233b", "#2b4773"] : ["#2d7a63", "#133d32", "#21614f", "#0d2b23", "#1c5243"];
      [0, 0.28, 0.55, 0.82, 1].forEach((o, i) => mg.addColorStop(o, stops[i]));
      c.fillStyle = mg;
      c.fill("evenodd");
      c.restore();
      trace();
      c.strokeStyle = rgba(p.bright, 0.52);
      c.lineWidth = Math.max(1, R * 0.015);
      c.stroke();
      c.beginPath(); c.arc(0, 0, root * 0.905, 0, Math.PI * 2);
      c.strokeStyle = "rgba(5,11,22,0.72)"; c.lineWidth = Math.max(1, R * 0.025); c.stroke();
      c.beginPath(); c.arc(0, 0, inner + R * 0.02, 0, Math.PI * 2);
      c.strokeStyle = rgba(p.core, 0.55); c.lineWidth = Math.max(1, R * 0.015); c.stroke();
      c.restore();
    }

    function compass(R: number, p: Pal) {
      const c = ctx!;
      const outerT = R * 0.89, innerT = R * 0.8;
      c.save();
      c.beginPath(); c.arc(0, 0, outerT, 0, Math.PI * 2); c.strokeStyle = rgba(p.bright, 0.35); c.lineWidth = Math.max(0.6, R * 0.01); c.stroke();
      c.beginPath(); c.arc(0, 0, innerT, 0, Math.PI * 2); c.strokeStyle = rgba(p.core, 0.28); c.lineWidth = Math.max(0.5, R * 0.008); c.stroke();
      const ticks = R < 30 ? 24 : 72;
      for (let i = 0; i < ticks; i++) {
        const k = (i * 72) / ticks;
        const a = (i * Math.PI * 2) / ticks - Math.PI / 2;
        const card = k % 18 === 0, inter = k % 9 === 0, major = k % 3 === 0;
        const r2 = card ? innerT - R * 0.04 : inter ? innerT - R * 0.015 : major ? innerT + R * 0.02 : innerT + R * 0.045;
        c.beginPath(); c.moveTo(Math.cos(a) * outerT, Math.sin(a) * outerT); c.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        c.strokeStyle = card ? rgba(p.bright, 0.85) : major ? rgba(p.core, 0.55) : rgba(p.core, 0.28);
        c.lineWidth = card ? Math.max(1, R * 0.018) : Math.max(0.5, R * 0.009);
        c.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4, main = i % 2 === 0;
        c.beginPath(); c.moveTo(Math.cos(a) * R * 0.48, Math.sin(a) * R * 0.48);
        const e = main ? innerT - R * 0.06 : innerT - R * 0.03;
        c.lineTo(Math.cos(a) * e, Math.sin(a) * e);
        c.strokeStyle = rgba(p.core, main ? 0.35 : 0.2); c.lineWidth = Math.max(0.5, R * 0.009); c.stroke();
      }
      if (full) {
        const fs = Math.max(9, Math.round(R * 0.115));
        c.font = `500 ${fs}px "JetBrains Mono", monospace`;
        c.textAlign = "center"; c.textBaseline = "middle";
        ([["N", -Math.PI / 2], ["E", 0], ["S", Math.PI / 2], ["W", Math.PI]] as const).forEach(([l, a]) => {
          c.fillStyle = l === "N" ? rgba(p.bright, 0.95) : rgba(p.core, 0.8);
          c.fillText(l, Math.cos(a) * R * 0.69, Math.sin(a) * R * 0.69);
        });
      }
      c.restore();
    }

    function core(R: number, p: Pal, now: number) {
      const c = ctx!;
      const coreR = R * 0.44;
      const pulse = 1 + Math.sin(now * 3.2) * 0.04;
      c.save();
      c.shadowColor = rgba(p.glow, 0.78);
      c.shadowBlur = R * 0.16;
      c.save();
      c.rotate(now * 0.9 + st.greenMix * 2.4);
      c.strokeStyle = rgba(p.core, 0.65);
      c.lineWidth = Math.max(1, R * 0.015);
      for (let i = 0; i < 3; i++) {
        const s = (i * Math.PI * 2) / 3 + 0.18, e = s + (Math.PI * 2) / 3 - 0.36;
        c.beginPath(); c.arc(0, 0, coreR * 1.14, s, e); c.stroke();
        c.fillStyle = rgba(p.bright, 0.95);
        c.beginPath(); c.arc(Math.cos(e) * coreR * 1.14, Math.sin(e) * coreR * 1.14, Math.max(1.2, R * 0.022), 0, Math.PI * 2); c.fill();
      }
      c.restore();
      const nl = coreR * 1.28, nw = coreR * 0.19;
      c.beginPath(); c.moveTo(0, -nl); c.lineTo(nw, 0); c.lineTo(-nw, 0); c.closePath();
      const ng = c.createLinearGradient(0, -nl, 0, 0);
      ng.addColorStop(0, rgba(p.bright, 0.98)); ng.addColorStop(1, rgba(p.core, 0.75));
      c.fillStyle = ng; c.fill();
      c.beginPath(); c.moveTo(0, nl); c.lineTo(nw, 0); c.lineTo(-nw, 0); c.closePath();
      c.fillStyle = rgba(p.deep, 0.92); c.fill();
      c.strokeStyle = rgba(p.core, 0.7); c.lineWidth = Math.max(0.6, R * 0.012); c.stroke();
      const cr = coreR * 0.76 * pulse, midY = Math.sin(now * 2.2) * cr * 0.14, fw = cr * 0.74, mid = midY + cr * 0.22;
      const facet = (ty: number, sx: number, fill: string) => { c.beginPath(); c.moveTo(0, ty); c.lineTo(sx, midY); c.lineTo(0, mid); c.closePath(); c.fillStyle = fill; c.fill(); };
      facet(-cr, -fw, rgba(p.bright, 0.95));
      facet(-cr, fw, rgba(p.core, 0.88));
      facet(cr, -fw, rgba(p.core, 0.68));
      facet(cr, fw, rgba(p.deep, 0.94));
      c.strokeStyle = rgba(p.bright, 0.92); c.lineWidth = Math.max(0.7, R * 0.014);
      c.beginPath(); c.moveTo(0, -cr); c.lineTo(fw, midY); c.lineTo(0, cr); c.lineTo(-fw, midY); c.closePath();
      c.moveTo(-fw, midY); c.lineTo(0, mid); c.lineTo(fw, midY); c.moveTo(0, -cr); c.lineTo(0, cr); c.stroke();
      c.fillStyle = "#ffffff";
      c.beginPath(); c.arc(0, midY + cr * 0.11, Math.max(1, R * 0.026), 0, Math.PI * 2); c.fill();
      c.restore();
    }

    function chart(R: number) {
      if (st.chartAlpha <= 0.01 || st.chartProgress <= 0.01) return;
      const c = ctx!;
      const ir = R * 0.85;
      const pts = SERIES.map(([y, vol], i) => ({ x: lerp(-0.76, 0.74, i / (SERIES.length - 1)), y, vol }));
      c.save();
      c.globalAlpha = clamp(st.chartAlpha, 0, 1);
      c.beginPath(); c.arc(0, 0, ir, 0, Math.PI * 2); c.clip();
      c.strokeStyle = "rgba(16,235,138,0.14)"; c.lineWidth = 0.85; c.setLineDash([2, 3]);
      for (let g = -2; g <= 2; g++) {
        c.beginPath(); c.moveTo(-ir, g * ir * 0.33); c.lineTo(ir, g * ir * 0.33); c.stroke();
        c.beginPath(); c.moveTo(g * ir * 0.35, -ir); c.lineTo(g * ir * 0.35, ir); c.stroke();
      }
      c.setLineDash([]);
      const segs = pts.length - 1, ex = st.chartProgress * segs, mi = Math.min(segs - 1, Math.floor(ex)), f = ex - mi;
      const act = pts.slice(0, mi + 1).map((q) => ({ x: q.x * ir, y: q.y * ir, vol: q.vol }));
      const a = pts[mi], b = pts[Math.min(segs, mi + 1)];
      const tx = lerp(a.x, b.x, f) * ir, ty = lerp(a.y, b.y, f) * ir;
      act.push({ x: tx, y: ty, vol: lerp(a.vol, b.vol, f) });
      const baseY = ir * 0.84, bw = Math.max(1, ((ir * 1.45) / pts.length) * 0.58);
      act.forEach((q, i) => {
        const up = q.y <= (i > 0 ? act[i - 1].y : q.y + 1);
        const h = q.vol * ir * 0.26;
        c.fillStyle = up ? "rgba(16,245,145,0.32)" : "rgba(248,113,113,0.24)";
        c.fillRect(q.x - bw / 2, baseY - h, bw, h);
      });
      const ag = c.createLinearGradient(0, -ir * 0.7, 0, ir * 0.82);
      ag.addColorStop(0, "rgba(16,245,145,0.36)"); ag.addColorStop(0.65, "rgba(16,185,129,0.10)"); ag.addColorStop(1, "rgba(6,95,65,0)");
      c.beginPath(); c.moveTo(act[0].x, baseY); act.forEach((q) => c.lineTo(q.x, q.y)); c.lineTo(tx, baseY); c.closePath(); c.fillStyle = ag; c.fill();
      c.strokeStyle = "rgba(56,248,226,0.55)"; c.lineWidth = Math.max(0.8, R * 0.013);
      c.beginPath(); let ema = act[0].y; c.moveTo(act[0].x, ema);
      for (let i = 1; i < act.length; i++) { ema = lerp(ema, act[i].y, 0.34); c.lineTo(act[i].x, ema); }
      c.stroke();
      c.save(); c.shadowColor = "#10ff96"; c.shadowBlur = R * 0.13; c.strokeStyle = "#7dffca"; c.lineWidth = Math.max(1.2, R * 0.025);
      c.beginPath(); c.moveTo(act[0].x, act[0].y); act.forEach((q) => c.lineTo(q.x, q.y)); c.stroke(); c.restore();
      if (full) {
        c.strokeStyle = "rgba(125,255,202,0.42)"; c.lineWidth = 0.9; c.setLineDash([2, 2]);
        c.beginPath(); c.moveTo(-ir, ty); c.lineTo(ir, ty); c.moveTo(tx, -ir); c.lineTo(tx, ir); c.stroke(); c.setLineDash([]);
        c.strokeStyle = "rgba(16,255,150,0.65)"; c.lineWidth = 1.3;
        c.beginPath(); c.arc(tx, ty, Math.max(5.5, R * 0.068), 0, Math.PI * 2); c.stroke();
      }
      c.fillStyle = "#ffffff"; c.shadowColor = "#10ff96"; c.shadowBlur = 12;
      c.beginPath(); c.arc(tx, ty, Math.max(1.4, R * 0.034), 0, Math.PI * 2); c.fill();
      c.restore();
    }

    function coin(R: number, now: number) {
      const c = ctx!;
      const p = palette(st.greenMix);
      const cosA = Math.cos(st.spinAngle);
      const sx = Math.max(0.055, Math.abs(cosA));
      const thick = R * 0.11 * Math.sin(Math.abs(st.spinAngle) % Math.PI);
      c.save();
      c.translate(cx, cy);
      const halo = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.25);
      halo.addColorStop(0, rgba(p.glow, 0.34 + st.greenMix * 0.18)); halo.addColorStop(0.7, rgba(p.core, 0.12)); halo.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = halo; c.beginPath(); c.arc(0, 0, R * 1.25, 0, Math.PI * 2); c.fill();
      if (thick > 0.5) {
        c.save(); c.translate((cosA >= 0 ? -1 : 1) * thick * 0.5, 0); c.scale(sx, 1);
        c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fillStyle = rgba(p.deep, 0.92); c.fill();
        c.strokeStyle = rgba(p.bright, 0.75); c.lineWidth = Math.max(1, R * 0.02); c.stroke(); c.restore();
      }
      c.scale(sx, 1);
      const cg = c.createRadialGradient(-R * 0.28, -R * 0.28, R * 0.06, 0, 0, R);
      cg.addColorStop(0, rgba(p.bright, 0.44)); cg.addColorStop(0.45, rgba(p.core, 0.3)); cg.addColorStop(0.85, rgba(p.deep, 0.76)); cg.addColorStop(1, rgba(p.core, 0.58));
      c.save(); c.shadowColor = rgba(p.glow, 0.55); c.shadowBlur = R * 0.2;
      c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fillStyle = cg; c.fill(); c.restore();
      c.beginPath(); c.arc(0, 0, R * 0.965, 0, Math.PI * 2); c.strokeStyle = rgba(p.bright, 0.88); c.lineWidth = Math.max(1, R * 0.032); c.stroke();
      compass(R, p);
      chart(R);
      core(R, p, now);
      c.save();
      c.beginPath(); c.arc(0, 0, R * 0.95, 0, Math.PI * 2); c.clip();
      if (R > 24) {
        c.fillStyle = rgba(p.bright, 0.06);
        const ls = Math.max(4, R * 0.055);
        for (let y = -R; y < R; y += ls) c.fillRect(-R, y, R * 2, 1.2);
      }
      const so = Math.sin(now * 1.4 + st.spinAngle) * R * 0.45;
      const sg = c.createLinearGradient(-R + so, -R, R * 0.6 + so, R);
      sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.5, rgba(p.bright, 0.22)); sg.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = sg; c.fillRect(-R, -R, R * 2, R * 2);
      c.restore();
      c.restore();
    }

    function voxelCube(x: number, y: number, s: number, alpha: number, p: Pal, shade: number) {
      const c = ctx!, h = s / 2, d = s * 0.38;
      c.save(); c.translate(x, y); c.globalAlpha = clamp(alpha, 0, 1);
      c.fillStyle = rgba(p.core, 0.72 * shade); c.fillRect(-h, -h, s, s);
      c.beginPath(); c.moveTo(-h, -h); c.lineTo(-h + d, -h - d * 0.7); c.lineTo(h + d, -h - d * 0.7); c.lineTo(h, -h); c.closePath();
      c.fillStyle = rgba(p.bright, 0.85 * shade); c.fill();
      c.beginPath(); c.moveTo(h, -h); c.lineTo(h + d, -h - d * 0.7); c.lineTo(h + d, h - d * 0.7); c.lineTo(h, h); c.closePath();
      c.fillStyle = rgba(p.deep, 0.9); c.fill();
      if (s > 3) { c.strokeStyle = rgba(p.bright, 0.75); c.lineWidth = 0.85; c.strokeRect(-h, -h, s, s); }
      c.restore();
    }

    function assembly(progress: number, now: number) {
      const p = palette(0);
      const R = coinR;
      if (progress > 0.35) {
        ctx!.save(); ctx!.globalAlpha = clamp((progress - 0.35) / 0.65, 0, 1) * 0.85;
        const keep = { ...st };
        st.spinAngle = 0; st.greenMix = 0; st.chartAlpha = 0;
        coin(R, now);
        Object.assign(st, { spinAngle: keep.spinAngle, greenMix: keep.greenMix, chartAlpha: keep.chartAlpha });
        ctx!.restore();
      }
      for (const v of voxels) {
        const lt = clamp((progress - v.delay) / (1 - v.delay), 0, 1);
        if (lt <= 0) continue;
        const e = easeOutBack(lt);
        const vx = cx + lerp(v.startOx, v.nx, e) * R, vy = cy + lerp(v.startOy, v.ny, e) * R;
        const a = clamp(lt * 1.6, 0, 1) * (progress > 0.75 ? 1 - (progress - 0.75) / 0.25 : 1);
        if (a > 0.02) voxelCube(vx, vy, v.sizeFactor * R * lerp(v.startScale, 1, easeOutCubic(lt)), a, p, v.shade);
      }
      if (progress < 0.96) {
        const sy = lerp(R * 1.15, -R * 1.15, easeInOutCubic(progress));
        const hw = Math.sqrt(Math.max(0, R * R - Math.min(R * 0.95, Math.abs(sy)) ** 2));
        if (hw > 2) {
          ctx!.save(); ctx!.shadowColor = "#38bdf8"; ctx!.shadowBlur = full ? 16 : 6;
          ctx!.strokeStyle = "rgba(186,242,255,0.9)"; ctx!.lineWidth = full ? 2.2 : 1.2;
          ctx!.beginPath(); ctx!.moveTo(cx - hw, cy + sy); ctx!.lineTo(cx + hw, cy + sy); ctx!.stroke(); ctx!.restore();
        }
      }
    }

    function ripples(now: number) {
      for (let i = st.ripples.length - 1; i >= 0; i--) {
        const r = st.ripples[i];
        const t = (now - r.start) / r.dur;
        if (t >= 1) { st.ripples.splice(i, 1); continue; }
        ctx!.save();
        ctx!.strokeStyle = rgba(r.green ? [16, 235, 138] : [56, 189, 248], (1 - t) * 0.55);
        ctx!.lineWidth = Math.max(1, (1 - t) * (full ? 3.2 : 1.6));
        ctx!.beginPath(); ctx!.arc(cx, cy, lerp(coinR * 0.7, r.max, easeOutCubic(t)), 0, Math.PI * 2); ctx!.stroke();
        ctx!.restore();
      }
    }

    /* ---------- ciclo ---------- */

    const sec = () => performance.now() / 1000;
    let raf = 0;
    let running = false;
    let visible = true;
    let lastFrame = 0;
    let lastStatus = "";
    // Em tamanhos pequenos e em repouso, 30 quadros por segundo bastam.
    // Em repouso o balanço é sutil: 12 quadros/s bastam, e nada se mexe até a página terminar de carregar
    const idleInterval = full ? 1 / 30 : 1 / 12;
    const settled = () => document.readyState === "complete" && performance.now() > 4000;
    let wake = 0;
    const idleWake = () => { if (!wake) wake = window.setTimeout(() => { wake = 0; schedule(); }, 1000); };

    function frame(ms: number) {
      raf = 0;
      const now = ms / 1000;
      const busy = st.assembling || st.spinning || st.ripples.length > 0;
      if (!busy && (!settled() || now - lastFrame < idleInterval)) { if (settled()) schedule(); else idleWake(); return; }
      lastFrame = now;
      let prog = 1;
      if (st.assembling) {
        prog = clamp((now - st.assemblyStart) / assemblyDuration, 0, 1);
        if (prog >= 1) { st.assembling = false; if (st.pendingAutoSpin) { st.pendingAutoSpin = false; startSpin(now); } }
      }
      if (st.spinning) {
        const t = clamp((now - st.spinStart) / spinDuration, 0, 1);
        st.spinAngle = easeInOutCubic(t) * Math.PI * 4;
        st.gearAngle = easeInOutCubic(t) * Math.PI * 6;
        st.greenMix = t < 0.22 ? easeOutCubic(t / 0.22) : t < 0.76 ? 1 : 1 - easeInOutCubic((t - 0.76) / 0.24);
        st.chartProgress = easeOutCubic(clamp((t - 0.12) / 0.62, 0, 1));
        st.chartAlpha = t < 0.16 ? t / 0.16 : t < 0.78 ? 1 : 1 - (t - 0.78) / 0.22;
        if (t >= 1) Object.assign(st, { spinning: false, spinAngle: 0, gearAngle: 0, greenMix: 0, chartProgress: 0, chartAlpha: 0 });
      } else {
        st.spinAngle = Math.sin(now * 1.4) * 0.05;
      }
      const key = st.assembling ? "assembling" : st.spinning ? "spinning" : "idle";
      if (key !== lastStatus) { lastStatus = key; statusCb.current?.(key); }
      paint(now, prog);
      schedule();
    }

    function paint(now: number, prog = 1) {
      const c = ctx!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, size, size);
      if (full) aura(now);
      ripples(now);
      gear();
      if (st.assembling) assembly(prog, now);
      else coin(coinR, now);
    }

    function schedule() {
      if (running && visible && !raf) raf = requestAnimationFrame(frame);
    }

    function startSpin(now = sec()) {
      st.assembling = false;
      st.spinning = true;
      st.spinStart = now;
      st.ripples.push({ start: now, dur: 1.35, max: full ? gearR * 1.55 : gearR * 1.05, green: true });
      schedule();
    }

    function startAssembly(now = sec()) {
      Object.assign(st, { assembling: true, assemblyStart: now, spinning: false, spinAngle: 0, gearAngle: 0, greenMix: 0, chartProgress: 0, chartAlpha: 0 });
      st.ripples.push({ start: now, dur: 1.1, max: full ? gearR * 1.35 : gearR, green: false });
      schedule();
    }

    const still = () => { st.spinAngle = 0; paint(0); };

    api.current = {
      spin: () => { if (calm()) return; startSpin(); },
      assemble: (thenSpin = false) => { if (calm()) return; st.pendingAutoSpin = thenSpin; startAssembly(); },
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
        if (!calm()) { st.pendingAutoSpin = autoSpin; startAssembly(); }
      }
      schedule();
    });
    io.observe(canvas);
    sync();
    if (!intro && autoSpin && !calm()) startSpin();

    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    mq.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);

    const onClick = () => clickToSpin && api.current.spin();
    const onEnter = (e: PointerEvent) => hoverSpin && e.pointerType === "mouse" && !st.spinning && api.current.spin();
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("pointerenter", onEnter);

    return () => {
      window.clearTimeout(wake);
      running = false;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      mo.disconnect();
      mq.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("pointerenter", onEnter);
    };
  }, [size, variant, intro, autoSpin, clickToSpin, hoverSpin, spinDuration, assemblyDuration]);

  return (
    <canvas
      ref={canvasRef}
      className={`mx-logo ${className}`}
      style={{ width: size, height: size }}
      width={size}
      height={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
});
