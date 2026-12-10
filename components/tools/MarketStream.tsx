"use client";

import { useEffect, useRef } from "react";

/**
 * Cena decorativa do topo de /ferramentas: velas geradas por passeio aleatório rolando na tela,
 * média móvel com brilho, livro de ofertas pulsando à direita e uma linha de varredura.
 * Dados FICTÍCIOS (não é cotação). Pausa fora da tela, em aba oculta e com animações desligadas.
 */
export function MarketStream() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const off = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, dpr = 1, raf = 0, visible = true, last = 0, shift = 0;
    const CW = 14; // largura de cada vela
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    type C = { o: number; h: number; l: number; c: number; v: number };
    const candles: C[] = [];
    let price = 100;
    const next = (): C => {
      const o = price;
      const drift = (rnd() - 0.47) * 2.4;
      const c = Math.max(20, o + drift);
      const h = Math.max(o, c) + rnd() * 1.4, l = Math.min(o, c) - rnd() * 1.4;
      price = c;
      return { o, h, l, c, v: 0.3 + rnd() };
    };
    const book = Array.from({ length: 14 }, () => rnd());

    const resize = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const need = Math.ceil(W / CW) + 4;
      while (candles.length < need) candles.push(next());
      draw(0);
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, W, H);
      const chartW = W * (W > 700 ? 0.8 : 1);
      // grade
      ctx.strokeStyle = "rgba(125, 211, 252, 0.07)"; ctx.lineWidth = 1;
      for (let x = (-shift % 40); x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      const vis = candles.slice(-Math.ceil(chartW / CW) - 2);
      let lo = Infinity, hi = -Infinity;
      for (const c of vis) { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h); }
      const pad = (hi - lo) * 0.15 + 1;
      lo -= pad; hi += pad;
      const y = (v: number) => H * 0.08 + (1 - (v - lo) / (hi - lo)) * H * 0.72;
      const x0 = chartW - vis.length * CW + CW - shift;
      // volume
      vis.forEach((c, i) => {
        const x = x0 + i * CW;
        ctx.fillStyle = c.c >= c.o ? "rgba(16, 217, 138, 0.16)" : "rgba(255, 107, 107, 0.14)";
        const vh = c.v * H * 0.14;
        ctx.fillRect(x - CW * 0.3, H - vh, CW * 0.6, vh);
      });
      // velas
      vis.forEach((c, i) => {
        const x = x0 + i * CW, up = c.c >= c.o;
        const col = up ? "16, 217, 138" : "255, 107, 107";
        ctx.strokeStyle = `rgba(${col}, 0.55)`; ctx.fillStyle = `rgba(${col}, ${i === vis.length - 1 ? 0.9 : 0.42})`;
        ctx.beginPath(); ctx.moveTo(x + 0.5, y(c.h)); ctx.lineTo(x + 0.5, y(c.l)); ctx.stroke();
        const top = y(Math.max(c.o, c.c)), bot = y(Math.min(c.o, c.c));
        ctx.fillRect(x - CW * 0.32, top, CW * 0.64, Math.max(1.5, bot - top));
      });
      // média móvel (9) com brilho
      ctx.save();
      ctx.shadowColor = "rgba(56, 189, 248, 0.9)"; ctx.shadowBlur = 10;
      ctx.strokeStyle = "rgba(125, 211, 252, 0.9)"; ctx.lineWidth = 1.6;
      ctx.beginPath();
      vis.forEach((_, i) => {
        const s = vis.slice(Math.max(0, i - 8), i + 1), m = s.reduce((a, c) => a + c.c, 0) / s.length;
        const px = x0 + i * CW, py = y(m);
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
      // linha do último preço
      const lc = vis[vis.length - 1];
      const ly = y(lc.c);
      ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(125, 249, 255, 0.45)";
      ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(chartW, ly); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "rgba(4, 17, 29, 0.9)"; ctx.fillRect(chartW - 58, ly - 9, 56, 18);
      ctx.strokeStyle = "rgba(125, 249, 255, 0.7)"; ctx.strokeRect(chartW - 58, ly - 9, 56, 18);
      ctx.fillStyle = "#c8f6ff"; ctx.font = "11px 'JetBrains Mono', monospace"; ctx.textAlign = "center";
      ctx.fillText(lc.c.toFixed(2), chartW - 30, ly + 4);
      // livro de ofertas
      if (W > 700) {
        const bx = chartW + 18, bw = W - bx - 12, rows = book.length, rh = (H * 0.8) / rows;
        book.forEach((b, i) => {
          const bid = i >= rows / 2;
          const wv = (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t / 900 + i * 1.7) * b)) * bw;
          ctx.fillStyle = bid ? "rgba(16, 217, 138, 0.22)" : "rgba(255, 107, 107, 0.2)";
          ctx.fillRect(bx + bw - wv, H * 0.1 + i * rh + 2, wv, rh - 4);
          ctx.fillStyle = "rgba(159, 176, 201, 0.75)"; ctx.textAlign = "left"; ctx.font = "10px 'JetBrains Mono', monospace";
          ctx.fillText((lc.c + (rows / 2 - i - 0.5) * 0.05).toFixed(2), bx + 4, H * 0.1 + i * rh + rh / 2 + 3);
        });
      }
      // varredura
      const sx = ((t / 14) % (W + 200)) - 100;
      const g = ctx.createLinearGradient(sx - 80, 0, sx, 0);
      g.addColorStop(0, "rgba(56, 189, 248, 0)"); g.addColorStop(1, "rgba(56, 189, 248, 0.12)");
      ctx.fillStyle = g; ctx.fillRect(sx - 80, 0, 80, H);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || off()) return;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      shift += dt * 0.018;
      // a última vela "respira" enquanto se forma
      const lc = candles[candles.length - 1];
      lc.c = Math.max(20, lc.c + (rnd() - 0.5) * 0.25);
      lc.h = Math.max(lc.h, lc.c); lc.l = Math.min(lc.l, lc.c);
      if (shift >= CW) { shift -= CW; price = lc.c; candles.push(next()); if (candles.length > 400) candles.splice(0, 100); }
      draw(now);
    };

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; });
    io.observe(cv);
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    const vis = () => { visible = !document.hidden; last = 0; };
    document.addEventListener("visibilitychange", vis);
    resize();
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", vis); };
  }, []);

  return <canvas ref={ref} className="mstream" aria-hidden />;
}
