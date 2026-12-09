"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MonthlyPoint } from "@/lib/market";
import { motionOff, useInView } from "./useInView";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ITEMS = ["🍞", "🥛", "☕", "🍚", "🫘", "🍌", "🥚", "🧀", "🍅", "🧈"];

/**
 * Máquina do tempo: quanto R$ 100 de um ano antigo valem hoje, com o IPCA oficial mês a mês.
 * A cédula encolhe e a cesta perde itens conforme o poder de compra cai.
 */
export function InflationMachine({ series }: { series: MonthlyPoint[] }) {
  const firstYear = Number(series[0].month.slice(0, 4));
  const lastYear = Number(series.at(-1)!.month.slice(0, 4));
  const [year, setYear] = useState(Math.max(firstYear, lastYear - 10));
  const [shown, setShown] = useState(1); // valor animado do poder de compra (1 = 100%)
  const [ref, seen] = useInView<HTMLDivElement>();
  const raf = useRef(0);

  // Índice acumulado: fator de cada mês desde o início da série
  const idx = useMemo(() => {
    const out: Array<{ month: string; f: number }> = [];
    let f = 1;
    for (const p of series) { f *= 1 + p.value / 100; out.push({ month: p.month, f }); }
    return out;
  }, [series]);

  const startI = Math.max(0, idx.findIndex((p) => p.month.startsWith(`${year}-`)) - 1);
  const base = startI === 0 && year === firstYear ? 1 : idx[startI].f;
  const factor = idx.at(-1)!.f / base; // quanto os preços subiram desde jan/ano
  const power = 1 / factor;

  useEffect(() => {
    cancelAnimationFrame(raf.current);
    if (!seen) return;
    if (motionOff()) { setShown(power); return; }
    const from = shown, t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 700);
      setShown(from + (power - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [power, seen]);

  // Gráfico do índice acumulado com o ponto do ano escolhido
  const W = 320, H = 70;
  const fMax = idx.at(-1)!.f;
  const path = idx.filter((_, i) => i % 3 === 0 || i === idx.length - 1).map((p, i) => {
    const k = idx.indexOf(p);
    return `${i ? "L" : "M"}${((k / (idx.length - 1)) * W).toFixed(1)} ${(H - (Math.log(p.f) / Math.log(fMax)) * (H - 6) - 3).toFixed(1)}`;
  }).join(" ");
  const mx = (startI / (idx.length - 1)) * W;
  const items = Math.round(shown * ITEMS.length);

  return (
    <div className="tm" ref={ref}>
      <label className="tm-year">
        <span>R$ 100 em <b className="mono">{year}</b></span>
        <input type="range" min={firstYear} max={lastYear - 1} value={year} onChange={(e) => setYear(+e.target.value)} aria-label="Ano de partida" />
        <span className="tm-scale dim mono"><span>{firstYear}</span><span>{lastYear - 1}</span></span>
      </label>

      <div className="tm-main">
        <div className="tm-note" aria-hidden>
          <div className="tm-note-full"><span>R$ 100</span></div>
          <div className="tm-note-left" style={{ transform: `scaleX(${shown})` }} />
          <span className="tm-note-val">hoje compra R$ {Math.round(shown * 100)}</span>
        </div>
        <div className="tm-basket" aria-hidden>
          {ITEMS.map((it, i) => <span key={i} className={i < items ? "on" : ""}>{it}</span>)}
        </div>
      </div>

      <p className="tm-out" aria-live="polite">
        O que custava <b>R$ 100</b> em janeiro de {year} custa hoje <strong>{brl(100 * factor)}</strong>.<br />
        <span className="dim">Os preços subiram {((factor - 1) * 100).toFixed(0)}%. R$ 100 guardados no colchão desde então compram só {Math.round(power * 100)}% do que compravam.</span>
      </p>

      <svg className="tm-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Inflação acumulada de ${firstYear} até hoje`}>
        <path d={path} className="tm-line" />
        <line x1={mx} x2={mx} y1={0} y2={H} className="tm-mark" />
        <circle cx={mx} cy={H - (Math.log(base) / Math.log(fMax)) * (H - 6) - 3} r={3.5} className="tm-dot" />
      </svg>
      <p className="dim tm-cap">Preços acumulados desde {firstYear} (escala logarítmica). Itens da cesta são ilustrativos.</p>
    </div>
  );
}
