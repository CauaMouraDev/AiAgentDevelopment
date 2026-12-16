"use client";

import { useEffect, useRef, useState } from "react";
import { poly, proj, type Cam, type V3 } from "@/components/fx/project3d";

export type SurfaceLine = { key: string; label: string; rate: number; note: string; color: string };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct = (v: number) => `${v.toFixed(2).replace(".", ",")}%`;
const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
const ACC = "125, 211, 252";
const MONO = "10px 'JetBrains Mono', monospace";

/**
 * Superfície 3D dos juros compostos: tempo × taxa × patrimônio. As linhas sobre a superfície usam as taxas
 * de hoje (BCB e Tesouro Direto). Arraste ou use as setas para girar. Valores brutos, taxas constantes.
 */
export function RateSurface({ lines, asOf }: { lines: SurfaceLine[]; asOf: string }) {
  const [principal, setPrincipal] = useState(10000);
  const [years, setYears] = useState(20);
  const cv = useRef<HTMLCanvasElement>(null);
  const view = useRef({ a: -0.62, b: 0.5, drag: false, px: 0, py: 0, idle: 0, dirty: true });
  const params = useRef({ principal, years });
  params.current = { principal, years };
  useEffect(() => { view.current.dirty = true; }, [principal, years]);

  useEffect(() => {
    const c = cv.current, ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    let W = 0, H = 0, raf = 0, visible = true, last = 0;
    const resize = () => {
      const r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); view.current.dirty = true;
    };
    const rMax = Math.max(...lines.map((l) => l.rate)) * 1.15;
    const draw = () => {
      const { principal: P, years: Y } = params.current, v = view.current;
      ctx.clearRect(0, 0, W, H);
      const wide = W > 640;
      const cam: Cam = { a: v.a, b: v.b, ox: W * (wide ? 0.46 : 0.5), oy: H * 0.56, k: Math.min(W / 7, H / 4.3), d: 9 };
      const vMax = P * Math.pow(1 + rMax / 100, Y);
      const X = (t: number) => -2.4 + (t / Y) * 4.8, Z = (r: number) => -1.6 + (r / rMax) * 3.2, Hh = (val: number) => (val / vMax) * 2.3;
      // superfície (malha) ordenada do fundo para a frente
      const NX = 24, NZ = 14, quads: Array<{ q: V3[]; d: number; h: number }> = [];
      const pt = (i: number, j: number): V3 => { const t = (i / NX) * Y, r = (j / NZ) * rMax; return [X(t), Hh(P * Math.pow(1 + r / 100, t)), Z(r)]; };
      for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
        const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)].map((p) => proj(p, cam));
        quads.push({ q, d: q.reduce((s, p) => s + p[2], 0) / 4, h: (pt(i, j)[1] + pt(i + 1, j + 1)[1]) / 4.6 });
      }
      quads.sort((m, n) => n.d - m.d);
      for (const { q, h } of quads) poly(ctx, q, `rgba(${ACC}, ${0.03 + 0.1 * h})`, `rgba(${ACC}, ${0.1 + 0.22 * h})`);
      // eixos e marcas
      ctx.font = MONO; ctx.fillStyle = "rgba(159, 176, 201, 0.85)"; ctx.textAlign = "center";
      for (let t = 0; t <= Y; t += Y > 20 ? 10 : 5) { const p = proj([X(t), 0, Z(rMax) + 0.25], cam); ctx.fillText(`${t}a`, p[0], p[1] + 12); }
      for (const r of [0, Math.round(rMax / 2), Math.floor(rMax)]) { const p = proj([X(Y) + 0.3, 0, Z(r)], cam); ctx.fillText(`${r}%`, p[0] + 8, p[1] + 4); }
      const ax = proj([0, 0, Z(rMax) + 0.65], cam), az = proj([X(Y) + 0.85, 0, 0], cam);
      ctx.fillText("anos →", ax[0], ax[1] + 12); ctx.fillText("taxa a.a. →", az[0], az[1]);
      // linhas dos produtos, com as taxas de hoje
      for (const l of lines) {
        ctx.strokeStyle = l.color; ctx.lineWidth = 2.2; ctx.beginPath();
        for (let k = 0; k <= 60; k++) { const t = (k / 60) * Y, p = proj([X(t), Hh(P * Math.pow(1 + l.rate / 100, t)), Z(l.rate)], cam); if (k) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
        ctx.stroke(); ctx.lineWidth = 1;
        const end = P * Math.pow(1 + l.rate / 100, Y), e = proj([X(Y), Hh(end), Z(l.rate)], cam), base = proj([X(Y), 0, Z(l.rate)], cam);
        ctx.save(); ctx.setLineDash([2, 3]); ctx.strokeStyle = l.color; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(base[0], base[1]); ctx.stroke(); ctx.restore();
        ctx.fillStyle = l.color; ctx.fillRect(e[0] - 3, e[1] - 3, 6, 6);
        if (wide) { ctx.textAlign = "left"; ctx.fillText(`${l.label} ${brl(end)}`, e[0] + 8, e[1] + 3); }
      }
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible) { last = 0; return; }
      const v = view.current, dt = last ? Math.min(64, now - last) : 16; last = now;
      if (!v.drag && !calm()) { v.idle += dt; if (v.idle > 1500) { v.a += dt * 0.00012; v.dirty = true; } }
      if (v.dirty) { draw(); v.dirty = false; }
    };
    const down = (e: PointerEvent) => { const v = view.current; v.drag = true; v.px = e.clientX; v.py = e.clientY; c.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      const v = view.current; if (!v.drag) return;
      v.a += (e.clientX - v.px) * 0.008; v.b = Math.min(1.1, Math.max(0.12, v.b + (e.clientY - v.py) * 0.005));
      v.px = e.clientX; v.py = e.clientY; v.idle = 0; v.dirty = true;
    };
    const up = () => { view.current.drag = false; view.current.idle = 0; };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    const ro = new ResizeObserver(resize);
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move); c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    io.observe(c); ro.observe(c); resize(); raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); c.removeEventListener("pointerdown", down); c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", up); c.removeEventListener("pointercancel", up); };
  }, [lines]);

  const onKey = (e: React.KeyboardEvent) => {
    const v = view.current, k = e.key;
    if (k === "ArrowLeft") v.a -= 0.12; else if (k === "ArrowRight") v.a += 0.12;
    else if (k === "ArrowUp") v.b = Math.max(0.12, v.b - 0.08); else if (k === "ArrowDown") v.b = Math.min(1.1, v.b + 0.08);
    else return;
    e.preventDefault(); v.idle = 0; v.dirty = true;
  };
  const results = lines.map((l) => ({ ...l, end: principal * Math.pow(1 + l.rate / 100, years) })).sort((a, b) => b.end - a.end);

  return (
    <div className="rs">
      <div className="rs-controls">
        <label>Valor inicial
          <input type="number" min={100} max={100000000} step={1000} value={principal} onChange={(e) => setPrincipal(Math.min(1e8, Math.max(100, Number(e.target.value) || 0)))} />
        </label>
        <div className="rs-years" role="group" aria-label="Prazo">
          {[5, 10, 20, 30].map((y) => <button key={y} type="button" aria-pressed={years === y} className={years === y ? "on" : ""} onClick={() => setYears(y)}>{y} anos</button>)}
        </div>
      </div>
      <div className="rs-stage">
        <canvas ref={cv} className="rs-canvas" tabIndex={0} onKeyDown={onKey} role="img"
          aria-label={`Superfície 3D de juros compostos para ${brl(principal)} em ${years} anos. ${results.map((r) => `${r.label}: ${brl(r.end)}`).join("; ")}. Use as setas para girar.`} />
        <span className="rs-hint dim">arraste ou use as setas para girar</span>
      </div>
      <ul className="rs-legend">
        {results.map((r) => (
          <li key={r.key}>
            <i style={{ background: r.color }} aria-hidden />
            <span><b>{r.label}</b> <span className="dim">{pct(r.rate)} a.a. · {r.note}</span></span>
            <strong>{brl(r.end)}</strong>
          </li>
        ))}
      </ul>
      <p className="dim rs-foot">Valores brutos, antes de IR, com as taxas de hoje mantidas constantes por todo o prazo ({asOf}). Simulação educativa, não é promessa de rentabilidade.</p>
    </div>
  );
}
