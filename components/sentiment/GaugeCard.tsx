"use client";

import { useEffect, useId, useState } from "react";
import type { Gauge, Zone } from "@/lib/sentiment";

const ZONES: Array<[number, number, string]> = [[0, 25, "#e5484d"], [25, 45, "#f5a524"], [45, 55, "#9fb0c9"], [55, 75, "#4ecf9a"], [75, 100, "#10d98a"]];
const COLOR: Record<Zone, string> = { "medo extremo": "#ff6b6b", medo: "#f5a524", neutro: "#c4d0e0", "ganância": "#4ecf9a", "ganância extrema": "#10d98a" };
const zoneOf = (s: number): Zone => (s < 25 ? "medo extremo" : s < 45 ? "medo" : s <= 55 ? "neutro" : s <= 75 ? "ganância" : "ganância extrema");

const motionOff = () => typeof window !== "undefined" &&
  (document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (v: number) => { const a = Math.PI * (1 - v / 100); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function GaugeCard({ g }: { g: Gauge }) {
  const id = useId();
  const [shown, setShown] = useState(motionOff() ? g.score : 0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (motionOff()) { setShown(g.score); return; }
    let raf = 0; const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - p, 4);
      setShown(g.score * e);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [g.score]);

  const a = Math.PI * (1 - shown / 100), cx = 100, cy = 96;
  const nx = cx + 70 * Math.cos(a), ny = cy - 70 * Math.sin(a);
  const score = Math.round(g.score);
  const when = new Date(g.asOf);
  const ext = g.sourceUrl.startsWith("http");
  const hist = g.history;
  const path = hist.length > 1 ? hist.map((p, i) => `${i ? "L" : "M"}${((i / (hist.length - 1)) * 100).toFixed(2)} ${(30 - (p.v / 100) * 30).toFixed(2)}`).join(" ") : "";

  return (
    <article className="card fg-card" aria-labelledby={`${id}-t`}>
      <header className="fg-head">
        <div><span id={`${id}-t`} className="fg-title">{g.title}</span><span className="fg-sub">{g.subtitle}</span></div>
        {g.of && <span className="fg-badge" title="Componentes com dado disponível agora">{g.components.length}/{g.of} componentes</span>}
      </header>
      <div className="fg-dial" role="img" aria-label={`${g.title}: ${score} de 100, ${g.zone}`}>
        <svg viewBox="0 0 200 110" aria-hidden>
          {ZONES.map(([a0, a1, c]) => <path key={a0} d={arc(cx, cy, 80, a0 + 0.6, a1 - 0.6)} stroke={c} className="fg-zone" />)}
          {[0, 25, 50, 75, 100].map((v) => {
            const t = Math.PI * (1 - v / 100);
            return <text key={v} x={cx + 96 * Math.cos(t)} y={cy - 96 * Math.sin(t) + 3} className="fg-tick">{v}</text>;
          })}
          <line x1={cx} y1={cy} x2={nx} y2={ny} className="fg-needle" />
          <circle cx={cx} cy={cy} r="5" className="fg-hub" />
        </svg>
        <div className="fg-read"><strong style={{ color: COLOR[g.zone] }}>{score}</strong><span style={{ color: COLOR[g.zone] }}>{g.zone}</span></div>
      </div>

      {g.previous.length > 0 && (
        <dl className="fg-prev">
          {g.previous.map((p) => (
            <div key={p.label}><dt>{p.label}</dt><dd style={{ color: COLOR[zoneOf(p.score)] }}>{Math.round(p.score)}</dd></div>
          ))}
        </dl>
      )}
      {path && (
        <figure className="fg-hist">
          <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden>
            <line x1="0" x2="100" y1="15" y2="15" className="fg-mid" />
            <path d={path} className="fg-line" vectorEffect="non-scaling-stroke" />
          </svg>
          <figcaption className="dim">Últimos {hist.length} registros</figcaption>
        </figure>
      )}

      <button type="button" className="fg-more" aria-expanded={open} aria-controls={`${id}-c`} onClick={() => setOpen((o) => !o)}>
        {open ? "Ocultar componentes" : g.id === "cripto" ? "Como é calculado" : "Ver componentes"}
      </button>
      <ul id={`${id}-c`} className="fg-comps" hidden={!open}>
        {g.components.map((c) => (
          <li key={c.id}>
            <div className="fg-c-head"><span>{c.label}</span><span className="fg-c-val">{Number.isFinite(c.score) ? `${Math.round(c.score)} · ${c.value}` : `peso ${c.value}`}</span></div>
            {Number.isFinite(c.score) && <div className="fg-c-bar" aria-hidden><span style={{ width: `${c.score}%`, background: COLOR[zoneOf(c.score)] }} /></div>}
            <small className="dim">{c.hint}</small>
          </li>
        ))}
      </ul>

      <p className="fg-src dim">
        {ext ? <a href={g.sourceUrl} target="_blank" rel="noopener noreferrer">{g.source}</a> : <a href={g.sourceUrl}>{g.source}</a>}
        {" · "}<time dateTime={g.asOf}>{when.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</time>
      </p>
    </article>
  );
}
