"use client";

import { useEffect, useRef, useState } from "react";
import { useMoneyInput } from "@/components/useMoneyInput";
import { poly, proj, type Cam, type V3 } from "@/components/fx/project3d";

export type SurfaceLine = { key: string; label: string; rate: number; note: string; color: string };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brlShortFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });
const brlShort = (v: number) => brlShortFmt.format(v);
const pct = (v: number) => `${v.toFixed(2).replace(".", ",")}%`;
const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
const ACC = "125, 211, 252";
const MONO = "10px 'JetBrains Mono', monospace";
const YEARS = [5, 10, 20, 30];
const CYCLE = 9000; // ms por prazo: cresce, mostra o resultado e passa ao próximo

/**
 * Superfície 3D dos juros compostos: tempo × taxa × patrimônio. As linhas sobre a superfície usam as taxas
 * de hoje (BCB e Tesouro Direto). Gira e cresce sozinha, dá para girar arrastando (duplo clique volta ao padrão);
 * parada com as animações desligadas. Rótulos nunca se sobrepõem. Valores brutos.
 */
export function RateSurface({ lines, asOf }: { lines: SurfaceLine[]; asOf: string }) {
  const [principal, setPrincipal] = useState(10000);
  const [years, setYears] = useState(20);
  const money = useMoneyInput({ value: principal, onChange: (v) => setPrincipal(v ?? 100), min: 100, max: 1e8, step: 1000 });
  /** Troca o prazo sozinha a cada ciclo (5 → 10 → 20 → 30 anos); para quando a pessoa escolhe um prazo. */
  const auto = useRef(true);
  const cv = useRef<HTMLCanvasElement>(null);
  const view = useRef({ a: -0.62, b: 0.5, t: 0, dirty: true });
  const params = useRef({ principal, years });
  params.current = { principal, years };
  useEffect(() => { view.current.dirty = true; }, [principal]);
  useEffect(() => { view.current.t = 0; view.current.dirty = true; }, [years]); // novo prazo: as linhas crescem de novo

  useEffect(() => {
    const c = cv.current, ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    let W = 0, H = 0, raf = 0, visible = true, last = 0;
    /** Relógio da rotação: nunca volta a zero, para a câmera não dar saltos ao trocar de prazo. */
    let clock = 0;
    /** Ajuste da câmera feito pela pessoa (arrastar). Duplo clique volta ao enquadramento padrão. */
    const user = { a: 0, b: 0, drag: null as null | { x: number; y: number; id: number }, idleUntil: 0 };
    const sparks: Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }> = [];
    const resize = () => {
      const r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); view.current.dirty = true;
    };
    const rMax = Math.max(...lines.map((l) => l.rate)) * 1.15;

    /* Rótulos sem sobreposição: cada texto reserva sua caixa; se colidir com outro ou sair do quadro,
       tenta as posições alternativas e, se nenhuma servir, não é desenhado (os mais importantes vão primeiro). */
    type Box = { x0: number; y0: number; x1: number; y1: number };
    let boxes: Box[] = [];
    const free = (b: Box) => b.x0 >= 4 && b.y0 >= 4 && b.x1 <= W - 4 && b.y1 <= H - 4 &&
      !boxes.some((o) => b.x0 < o.x1 + 4 && b.x1 > o.x0 - 4 && b.y0 < o.y1 + 2 && b.y1 > o.y0 - 2);
    const boxOf = (text: string, x: number, y: number, align: CanvasTextAlign): Box => {
      const w = ctx.measureText(text).width, x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
      return { x0, y0: y - 9, x1: x0 + w, y1: y + 3 };
    };
    const label = (text: string, x: number, y: number, color: string, align: CanvasTextAlign = "center", tries: Array<[number, number]> = [[0, 0]]) => {
      for (const [dx, dy] of tries) {
        const b = boxOf(text, x + dx, y + dy, align);
        if (free(b)) {
          boxes.push(b);
          // Fundo escuro: o texto continua legível mesmo quando passa sobre a malha ou uma curva
          ctx.fillStyle = "rgba(4, 9, 18, 0.78)"; ctx.fillRect(b.x0 - 3, b.y0 - 1, b.x1 - b.x0 + 6, b.y1 - b.y0 + 2);
          ctx.textAlign = align; ctx.fillStyle = color; ctx.fillText(text, x + dx, y + dy); return b;
        }
      }
      return null;
    };
    const reserve = (x0: number, y0: number, x1: number, y1: number) => boxes.push({ x0, y0, x1, y1 });

    const draw = (dt: number) => {
      const { principal: P, years: Y } = params.current, v = view.current;
      ctx.clearRect(0, 0, W, H);
      boxes = [];
      ctx.font = MONO;
      const wide = W > 640;
      const cam: Cam = { a: v.a, b: v.b, ox: W * (wide ? 0.44 : 0.4), oy: H * (wide ? 0.62 : 0.62), k: Math.min(W / (wide ? 7.2 : 7.6), H / 4.9), d: 9 };
      const vMax = P * Math.pow(1 + rMax / 100, Y);
      const X = (t: number) => -2.4 + (t / Y) * 4.8, Z = (r: number) => -1.6 + (r / rMax) * 3.2, Hh = (val: number) => (val / vMax) * 2.3;
      const surf = (t: number, r: number): V3 => [X(t), Hh(P * Math.pow(1 + r / 100, t)), Z(r)];

      // Progresso do ciclo: as linhas crescem do ano 0 até o prazo e param no resultado
      const ph = v.t < 0 ? 1 : (v.t % CYCLE) / CYCLE, grow = v.t < 0 ? 1 : Math.min(1, ph / 0.45);
      const tEnd = Y * (1 - Math.pow(1 - grow, 3)), steps = Math.max(2, Math.round(60 * (tEnd / Y)));

      // HUD: reserva o canto antes de tudo para nada escrever por cima
      ctx.textAlign = "left"; ctx.fillStyle = "rgba(125, 211, 252, 0.9)";
      const hud = `ANO ${tEnd.toFixed(1).replace(".", ",")} DE ${Y}`;
      ctx.fillText(hud, 14, 20); reserve(10, 8, 18 + ctx.measureText(hud).width, 30);
      ctx.fillStyle = "rgba(125, 211, 252, 0.15)"; ctx.fillRect(14, 26, 110, 2);
      ctx.fillStyle = "rgba(125, 211, 252, 0.85)"; ctx.fillRect(14, 26, 110 * (tEnd / Y), 2);
      const hint = "ARRASTE PARA GIRAR";
      ctx.fillStyle = "rgba(159, 176, 201, 0.45)"; ctx.textAlign = "right"; ctx.fillText(hint, W - 12, H - 10);
      reserve(W - 16 - ctx.measureText(hint).width, H - 22, W, H);

      // Superfície (malha) do fundo para a frente; a faixa já percorrida brilha mais
      const NX = 24, NZ = 14, quads: Array<{ q: V3[]; d: number; h: number; past: boolean }> = [];
      for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
        const t0 = (i / NX) * Y, t1 = ((i + 1) / NX) * Y, r0 = (j / NZ) * rMax, r1 = ((j + 1) / NZ) * rMax;
        const w3 = [surf(t0, r0), surf(t1, r0), surf(t1, r1), surf(t0, r1)];
        const q = w3.map((p) => proj(p, cam));
        quads.push({ q, d: q.reduce((s, p) => s + p[2], 0) / 4, h: (w3[0][1] + w3[2][1]) / 4.6, past: t1 <= tEnd + 1e-9 });
      }
      quads.sort((m, n) => n.d - m.d);
      for (const { q, h, past } of quads) {
        const k = past ? 1 : 0.55;
        poly(ctx, q, `rgba(${ACC}, ${(0.03 + 0.1 * h) * k})`, `rgba(${ACC}, ${(0.1 + 0.22 * h) * k})`);
      }

      // Plano de corte no ano atual: mostra onde cada taxa está naquele instante
      if (tEnd > 0.05) {
        const top: V3[] = [], NZc = 20;
        for (let j = 0; j <= NZc; j++) top.push(proj(surf(tEnd, (j / NZc) * rMax), cam));
        const base = [proj([X(tEnd), 0, Z(rMax)], cam), proj([X(tEnd), 0, Z(0)], cam)];
        poly(ctx, [...top, ...base], `rgba(${ACC}, 0.07)`);
        ctx.save(); ctx.shadowColor = `rgba(${ACC}, 0.9)`; ctx.shadowBlur = 10; ctx.strokeStyle = `rgba(${ACC}, 0.85)`; ctx.lineWidth = 1.5;
        ctx.beginPath(); top.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.restore();
      }

      // Linhas dos produtos com as taxas de hoje, cabeça luminosa e faíscas enquanto crescem
      const heads: Array<{ l: SurfaceLine; e: V3; end: number }> = [];
      for (const l of lines) {
        ctx.save(); ctx.shadowColor = l.color; ctx.shadowBlur = 8;
        ctx.strokeStyle = l.color; ctx.lineWidth = 2.4; ctx.beginPath();
        for (let k = 0; k <= steps; k++) { const t = (k / steps) * tEnd, p = proj([X(t), Hh(P * Math.pow(1 + l.rate / 100, t)), Z(l.rate)], cam); if (k) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
        ctx.stroke(); ctx.restore();
        const end = P * Math.pow(1 + l.rate / 100, tEnd), e = proj([X(tEnd), Hh(end), Z(l.rate)], cam), b0 = proj([X(tEnd), 0, Z(l.rate)], cam);
        ctx.save(); ctx.setLineDash([2, 3]); ctx.strokeStyle = l.color; ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(b0[0], b0[1]); ctx.stroke(); ctx.restore();
        const glow = ctx.createRadialGradient(e[0], e[1], 0, e[0], e[1], 12);
        glow.addColorStop(0, l.color); glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(e[0], e[1], 12, 0, 7); ctx.fill(); ctx.restore();
        ctx.fillStyle = l.color; ctx.beginPath(); ctx.arc(e[0], e[1], 3.2, 0, 7); ctx.fill();
        if (grow >= 1 && v.t >= 0) { // resultado alcançado: anel que pulsa
          const pr = ((v.t / 1400) % 1);
          ctx.save(); ctx.strokeStyle = l.color; ctx.globalAlpha = 0.6 * (1 - pr); ctx.beginPath(); ctx.arc(e[0], e[1], 4 + pr * 14, 0, 7); ctx.stroke(); ctx.restore();
        }
        if (grow < 1 && v.t >= 0 && sparks.length < 90 && Math.random() < dt / 40)
          sparks.push({ x: e[0], y: e[1], vx: (Math.random() - 0.5) * 0.04, vy: -0.03 - Math.random() * 0.04, life: 1, color: l.color });
        heads.push({ l, e, end });
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt / 900;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.globalAlpha = s.life * 0.8; ctx.fillStyle = s.color; ctx.fillRect(s.x - 1, s.y - 1, 2, 2);
      }
      ctx.globalAlpha = 1;

      // Os pontos das curvas ficam sempre visíveis: nenhum rótulo cobre a cabeça de uma linha
      for (const { e } of heads) reserve(e[0] - 6, e[1] - 6, e[0] + 6, e[1] + 6);
      // 1) Rótulos dos produtos (prioridade máxima). Taxas próximas caem no mesmo ponto: empilha na vertical.
      const tags = heads.map(({ l, e, end }) => ({ e, color: l.color, text: wide ? `${l.label} ${brl(end)}` : brlShort(end) }))
        .sort((m, n) => m.e[1] - n.e[1]);
      const GAP = 15;
      const ys = tags.map((g) => g.e[1] + 3);
      for (let i = 1; i < ys.length; i++) if (ys[i] < ys[i - 1] + GAP) ys[i] = ys[i - 1] + GAP;
      tags.forEach((g, i) => {
        const y = ys[i];
        const b = label(g.text, g.e[0] + 12, y, g.color, "left", [[0, 0], [0, -GAP], [0, GAP], [0, 2 * GAP]])
          ?? label(g.text, g.e[0] - 12, y, g.color, "right", [[0, 0], [0, -GAP], [0, GAP], [0, -2 * GAP], [0, 2 * GAP]]);
        if (b && Math.abs((b.y0 + b.y1) / 2 - g.e[1]) > 4) { // ligação quando o rótulo saiu da altura do ponto
          const lx = b.x0 > g.e[0] ? b.x0 - 2 : b.x1 + 2;
          ctx.save(); ctx.strokeStyle = g.color; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(g.e[0], g.e[1]); ctx.lineTo(lx, (b.y0 + b.y1) / 2); ctx.stroke(); ctx.restore();
        }
      });

      // 2) Marcas dos eixos (somem se não couberem) e 3) títulos dos eixos
      const dim = "rgba(159, 176, 201, 0.85)";
      const tStep = Y > 20 ? 10 : 5;
      // Prazo na borda da frente (taxa 0%), fora da área onde as curvas passam
      for (let t = 0; t <= Y; t += tStep) { const p = proj([X(t), 0, Z(0) - 0.35], cam); label(`${t}a`, p[0], p[1] + 10, dim, "center", [[0, 0], [0, 10], [0, -10]]); }
      for (const r of [0, Math.round(rMax / 2), Math.floor(rMax)]) { const p = proj([X(Y) + 0.35, 0, Z(r)], cam); label(`${r}%`, p[0] + 6, p[1] + 4, dim, "left", [[0, 0], [8, 0], [0, 10], [0, -10]]); }
      const ax = proj([0, 0, Z(0) - 0.85], cam), az = proj([X(Y) + 1, 0, 0], cam);
      label("anos →", ax[0], ax[1] + 12, dim, "center", [[0, 0], [0, 12], [40, 12], [-40, 12]]);
      label("taxa a.a. →", az[0], az[1] + 4, dim, "left", [[0, 0], [0, 14], [0, -14], [-30, 24]]);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible) { last = 0; return; }
      const v = view.current, dt = last ? Math.min(64, now - last) : 16; last = now;
      const B = (b: number) => Math.max(0.12, Math.min(1.05, b));
      if (calm()) {
        if (v.t >= 0 || v.dirty) { v.t = -1; v.a = -0.62 + user.a; v.b = B(0.5 + user.b); draw(0); v.dirty = false; }
        return;
      }
      if (v.t < 0) v.t = 0;
      v.t += dt;
      if (v.t >= CYCLE) {
        if (auto.current) setYears((y) => YEARS[(YEARS.indexOf(y) + 1) % YEARS.length]);
        v.t = 0;
      }
      if (!user.drag && now > user.idleUntil) clock += dt; // enquanto a pessoa gira, a rotação automática espera
      v.a = -0.62 + Math.sin(clock / 9000) * 0.55 + user.a;
      v.b = B(0.5 + Math.sin(clock / 13000) * 0.12 + user.b);
      draw(dt); v.dirty = false;
    };

    const down = (e: PointerEvent) => { user.drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; c.setPointerCapture(e.pointerId); c.classList.add("dragging"); };
    const move = (e: PointerEvent) => {
      const d = user.drag; if (!d || d.id !== e.pointerId) return;
      // Limites: a superfície nunca fica de costas nem vista de baixo
      user.a = Math.max(-0.9, Math.min(0.9, user.a + (e.clientX - d.x) * 0.004));
      user.b = Math.max(-0.3, Math.min(0.35, user.b + (e.clientY - d.y) * 0.003));
      d.x = e.clientX; d.y = e.clientY; view.current.dirty = true;
    };
    const up = (e: PointerEvent) => {
      if (!user.drag || user.drag.id !== e.pointerId) return;
      user.drag = null; user.idleUntil = performance.now() + 2500; c.classList.remove("dragging");
    };
    const reset = () => { user.a = 0; user.b = 0; view.current.dirty = true; };
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); c.addEventListener("dblclick", reset);

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    const ro = new ResizeObserver(resize);
    io.observe(c); ro.observe(c); resize(); raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      c.removeEventListener("pointerdown", down); c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up); c.removeEventListener("pointercancel", up); c.removeEventListener("dblclick", reset);
    };
  }, [lines]);

  const results = lines.map((l) => ({ ...l, end: principal * Math.pow(1 + l.rate / 100, years) })).sort((a, b) => b.end - a.end);

  return (
    <div className="rs">
      <div className="rs-controls">
        <label>Valor inicial (R$)
          <input {...money} />
        </label>
        <div className="rs-years" role="group" aria-label="Prazo">
          {YEARS.map((y) => <button key={y} type="button" aria-pressed={years === y} className={years === y ? "on" : ""} onClick={() => { auto.current = false; setYears(y); }}>{y} anos</button>)}
        </div>
      </div>
      <div className="rs-stage">
        <canvas ref={cv} className="rs-canvas" role="img"
          aria-label={`Superfície 3D de juros compostos para ${brl(principal)} em ${years} anos. ${results.map((r) => `${r.label}: ${brl(r.end)}`).join("; ")}.`} />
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
