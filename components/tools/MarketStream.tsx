"use client";

import { useEffect, useRef } from "react";
import type { Candle } from "@/lib/market";

const fmt = (v: number, d = 0) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });

/**
 * Cena do topo de /ferramentas: velas DIÁRIAS REAIS do Ibovespa (B3) sendo traçadas da esquerda para a direita,
 * média móvel de 21 pregões e um painel com estatísticas reais. Sem dados, mostra só a grade, sem números.
 * Pausa fora da tela, em aba oculta e com animações desligadas.
 */
export function MarketStream({ candles }: { candles: Candle[] | null }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const off = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const data = candles ?? [];
    let W = 0, H = 0, raf = 0, visible = true, last = 0, t = 0;
    let reveal = off() ? 1 : 0; // fração das velas já traçadas

    const resize = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const side = W > 700 ? 170 : 0, chartW = W - side;
      ctx.strokeStyle = "rgba(125, 211, 252, 0.07)"; ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      if (data.length > 10) {
        const n = Math.min(data.length, Math.max(30, Math.floor(chartW / 9)));
        const vis = data.slice(-n), CW = chartW / (n + 2);
        let lo = Infinity, hi = -Infinity;
        for (const c of vis) { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h); }
        const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
        const y = (v: number) => H * 0.1 + (1 - (v - lo) / (hi - lo)) * H * 0.78;
        const shown = Math.max(1, Math.floor(vis.length * reveal));
        for (let i = 0; i < shown; i++) {
          const c = vis[i], x = CW * (i + 1), up = c.c >= c.o, col = up ? "16, 217, 138" : "255, 107, 107";
          ctx.strokeStyle = `rgba(${col}, 0.55)`; ctx.fillStyle = `rgba(${col}, ${i === shown - 1 ? 0.95 : 0.45})`;
          ctx.beginPath(); ctx.moveTo(x + 0.5, y(c.h)); ctx.lineTo(x + 0.5, y(c.l)); ctx.stroke();
          const top = y(Math.max(c.o, c.c)), bot = y(Math.min(c.o, c.c));
          ctx.fillRect(x - CW * 0.32, top, CW * 0.64, Math.max(1.5, bot - top));
        }
        // média móvel de 21 pregões (com o histórico anterior à janela)
        const all = data.map((k) => k.c), off0 = data.length - n;
        ctx.save(); ctx.shadowColor = "rgba(56, 189, 248, 0.9)"; ctx.shadowBlur = 10;
        ctx.strokeStyle = "rgba(125, 211, 252, 0.9)"; ctx.lineWidth = 1.6; ctx.beginPath();
        for (let i = 0; i < shown; i++) {
          const j = off0 + i, s = all.slice(Math.max(0, j - 20), j + 1), m = s.reduce((a, b) => a + b, 0) / s.length;
          const px = CW * (i + 1), py = y(m);
          if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        }
        ctx.stroke(); ctx.restore();
        const lc = vis[shown - 1], ly = y(lc.c);
        ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(125, 249, 255, 0.45)";
        ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(chartW, ly); ctx.stroke(); ctx.setLineDash([]);
        ctx.font = "11px 'Monixing Sans Tab', monospace"; ctx.textAlign = "center";
        const label = fmt(lc.c), lw = ctx.measureText(label).width + 14;
        ctx.fillStyle = "rgba(4, 17, 29, 0.9)"; ctx.fillRect(chartW - lw - 4, ly - 9, lw, 18);
        ctx.strokeStyle = "rgba(125, 249, 255, 0.7)"; ctx.strokeRect(chartW - lw - 4, ly - 9, lw, 18);
        ctx.fillStyle = "#c8f6ff"; ctx.fillText(label, chartW - lw / 2 - 4, ly + 4);
        if (side) {
          const end = data.at(-1)!, prev = data.at(-2)!, win = data.slice(-126);
          const ma21 = all.slice(-21).reduce((a, b) => a + b, 0) / 21, chg = end.c / prev.c - 1;
          const rows: Array<[string, string, string?]> = [
            ["IBOVESPA", ""], ["FECHAMENTO", fmt(end.c)],
            ["DIA", `${chg >= 0 ? "+" : ""}${fmt(chg * 100, 2)}%`, chg >= 0 ? "#10d98a" : "#ff6b6b"],
            ["MÁX 6M", fmt(Math.max(...win.map((k) => k.h)))], ["MÍN 6M", fmt(Math.min(...win.map((k) => k.l)))],
            ["MM21", fmt(ma21)], ["PREGÃO", new Date(end.t).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })],
          ];
          ctx.textAlign = "left";
          rows.forEach(([k, v, c], i) => {
            const yy = H * 0.14 + i * 24;
            ctx.font = i === 0 ? "600 11px 'Monixing Sans Tab', monospace" : "10px 'Monixing Sans Tab', monospace";
            ctx.fillStyle = i === 0 ? "rgba(125, 211, 252, 0.85)" : "rgba(159, 176, 201, 0.7)";
            ctx.fillText(k, chartW + 16, yy);
            if (v) { ctx.textAlign = "right"; ctx.fillStyle = c ?? "rgba(226, 236, 248, 0.85)"; ctx.font = "11px 'Monixing Sans Tab', monospace"; ctx.fillText(v, W - 14, yy); ctx.textAlign = "left"; }
          });
        }
      }
      const sx = ((t / 14) % (W + 200)) - 100;
      const g = ctx.createLinearGradient(sx - 80, 0, sx, 0);
      g.addColorStop(0, "rgba(56, 189, 248, 0)"); g.addColorStop(1, "rgba(56, 189, 248, 0.12)");
      ctx.fillStyle = g; ctx.fillRect(sx - 80, 0, 80, H);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || off()) { if (reveal < 1 && off()) { reveal = 1; draw(); } return; }
      const dt = last ? Math.min(64, now - last) : 16;
      last = now; t += dt;
      reveal = Math.min(1, reveal + dt / 2600);
      draw();
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; });
    io.observe(cv);
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    const onVis = () => { visible = !document.hidden; last = 0; };
    document.addEventListener("visibilitychange", onVis);
    resize();
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, [candles]);

  return <canvas ref={ref} className="mstream" aria-hidden />;
}
