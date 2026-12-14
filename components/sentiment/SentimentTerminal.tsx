"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Gauge, Zone } from "@/lib/sentiment";

export type TerminalItem = { key: "b3" | "eua" | "cripto"; code: string; name: string; g: Gauge | null; source: string };

const ZONE_COLOR: Record<Zone, string> = { "medo extremo": "#ff5d5d", medo: "#f5a524", neutro: "#b7c4d6", "ganância": "#4ecf9a", "ganância extrema": "#10d98a" };
const zoneOf = (s: number): Zone => (s < 25 ? "medo extremo" : s < 45 ? "medo" : s <= 55 ? "neutro" : s <= 75 ? "ganância" : "ganância extrema");
const MARKET_COLOR: Record<TerminalItem["key"], string> = { b3: "#38bdf8", eua: "#b49cff", cripto: "#e8eef7" };
const fmtWhen = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const fmtDay = (t: number) => new Date(t).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit" });

const motionOff = () => typeof window !== "undefined" &&
  (document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);

/** Número que conta até o valor (uma vez, ao aparecer). */
function Count({ to }: { to: number }) {
  const [v, setV] = useState(to);
  useEffect(() => {
    if (motionOff()) { setV(to); return; }
    let raf = 0; const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 900);
      setV(to * (1 - Math.pow(1 - p, 4)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{Math.round(v)}</>;
}

/** Leitura cruzada dos mercados: um fato derivado dos números, sem previsão. */
function crossRead(gs: Gauge[]) {
  if (gs.length < 2) return null;
  const s = gs.map((g) => g.score), hi = Math.max(...s), lo = Math.min(...s);
  const top = gs[s.indexOf(hi)], low = gs[s.indexOf(lo)];
  const spread = Math.round(hi - lo);
  if (s.every((x) => x < 45)) return { tone: "fear", text: `Medo sincronizado: ${gs.length === 3 ? "os 3 mercados" : "os mercados"} estão na zona de medo ao mesmo tempo.` };
  if (s.every((x) => x > 55)) return { tone: "greed", text: `Ganância sincronizada: ${gs.length === 3 ? "os 3 mercados" : "os mercados"} estão na zona de ganância ao mesmo tempo.` };
  if (spread >= 30) return { tone: "split", text: `Divergência alta: ${spread} pontos entre ${top.title.toLowerCase()} (${Math.round(hi)}) e ${low.title.toLowerCase()} (${Math.round(lo)}).` };
  return { tone: "mixed", text: `Leituras mistas: ${spread} pontos separam o mercado mais otimista do mais cauteloso.` };
}

export function SentimentTerminal({ items }: { items: TerminalItem[] }) {
  const uid = useId();
  const live = items.filter((i): i is TerminalItem & { g: Gauge } => !!i.g);
  const [sel, setSel] = useState<TerminalItem["key"]>(live[0]?.key ?? "b3");
  const [armed, setArmed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [w, setW] = useState(1000);
  useEffect(() => {
    const el = root.current?.querySelector(".st-rail");
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width || 1000));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const TAG = 96; // largura aproximada de uma etiqueta, em px

  // Marcadores saem do 50 e deslizam até o valor quando o painel entra na tela
  useEffect(() => {
    if (motionOff() || !root.current) { setArmed(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setArmed(true); io.disconnect(); } }, { rootMargin: "0px 0px -15% 0px" });
    io.observe(root.current);
    return () => io.disconnect();
  }, []);

  // Linhas das etiquetas para não se sobreporem quando os valores estão próximos
  const rows = useMemo(() => {
    const sorted = [...live].sort((a, b) => a.g.score - b.g.score);
    const out: Record<string, number> = {};
    const lastAt: number[] = [];
    for (const it of sorted) {
      let r = 0;
      while (lastAt[r] !== undefined && ((it.g.score - lastAt[r]) / 100) * w < TAG + 8) r++;
      lastAt[r] = it.g.score; out[it.key] = r;
    }
    return out;
  }, [live, w]);
  // Desloca a etiqueta para dentro quando o valor está perto das bordas (a haste continua no ponto exato)
  const shift = (x: number) => { const px = (x / 100) * w; return px < TAG / 2 ? TAG / 2 - px : w - px < TAG / 2 ? -(TAG / 2 - (w - px)) : 0; };
  const maxRow = Math.max(0, ...Object.values(rows));
  const read = crossRead(live.map((i) => i.g));
  const latest = live.length ? live.map((i) => i.g.asOf).sort().at(-1)! : null;
  const cur = items.find((i) => i.key === sel) ?? items[0];

  const onKey = (e: KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const order = live.map((i) => i.key);
    const k = order.indexOf(sel);
    const next = e.key === "Home" ? 0 : e.key === "End" ? order.length - 1 : (k + (e.key === "ArrowRight" ? 1 : -1) + order.length) % order.length;
    setSel(order[next]);
    tabs.current[order[next]]?.focus();
  };

  return (
    <div className={`st${armed ? " is-armed" : ""}`} ref={root}>
      <div className="st-bar">
        <span className="st-tag"><i aria-hidden /> SENTIMENTO · 3 MERCADOS</span>
        {latest && <span className="st-time">atualizado {fmtWhen(latest)}</span>}
      </div>

      {/* Espectro único: os três mercados na mesma régua */}
      <div className="st-spectrum" style={{ ["--rows" as string]: maxRow + 1 }}>
        <div className="st-marks" role="tablist" aria-label="Escolha o mercado" onKeyDown={onKey}>
          {live.map((it) => {
            const on = it.key === sel;
            return (
              <button key={it.key} ref={(el) => { tabs.current[it.key] = el; }} type="button" role="tab" id={`${uid}-tab-${it.key}`}
                aria-selected={on} aria-controls={`${uid}-panel`} tabIndex={on ? 0 : -1}
                className={`st-mk${on ? " is-on" : ""}`} onClick={() => setSel(it.key)}
                style={{ ["--x" as string]: `${armed ? it.g.score : 50}%`, ["--row" as string]: rows[it.key], ["--mc" as string]: MARKET_COLOR[it.key], ["--sh" as string]: `${shift(armed ? it.g.score : 50)}px` }}
                aria-label={`${it.name}: ${Math.round(it.g.score)} de 100, ${it.g.zone}`}>
                <span className="st-mk-tag"><b>{it.code}</b><em>{Math.round(it.g.score)}</em></span>
                <span className="st-mk-stem" aria-hidden />
              </button>
            );
          })}
        </div>
        <div className="st-rail" aria-hidden>
          <div className="st-leds" />
          {live.map((it) => (
            <span key={it.key} className={`st-glow${it.key === sel ? " is-on" : ""}`} style={{ ["--x" as string]: `${armed ? it.g.score : 50}%`, ["--mc" as string]: MARKET_COLOR[it.key] }} />
          ))}
        </div>
        <div className="st-scale" aria-hidden>
          {[0, 25, 45, 55, 75, 100].map((v) => <span key={v} style={{ left: `${v}%` }}>{v}</span>)}
        </div>
        <div className="st-zones" aria-hidden>
          <span style={{ width: "25%" }}>medo extremo</span><span style={{ width: "20%" }}>medo</span><span style={{ width: "10%" }}>neutro</span>
          <span style={{ width: "20%" }}>ganância</span><span style={{ width: "25%" }}>ganância extrema</span>
        </div>
        {/* Rastro: onde cada mercado estava há ~1 mês */}
        <div className="st-drift" aria-hidden>
          {live.map((it) => {
            const past = it.g.previous.find((p) => /m[eê]s/i.test(p.label)) ?? it.g.previous.at(-1);
            if (!past) return <div key={it.key} className="st-lane" />;
            const a = Math.min(past.score, it.g.score), b = Math.max(past.score, it.g.score);
            return (
              <div key={it.key} className={`st-lane${it.key === sel ? " is-on" : ""}`} style={{ ["--mc" as string]: MARKET_COLOR[it.key] }}>
                <span className="st-trail" style={{ left: `${a}%`, width: `${b - a}%` }} />
                <span className="st-ghost" style={{ left: `${past.score}%` }} />
                <span className="st-now" style={{ left: `${it.g.score}%` }} />
              </div>
            );
          })}
        </div>
        <p className="st-legend">
          {live.map((it) => <span key={it.key} style={{ ["--mc" as string]: MARKET_COLOR[it.key] }}><i aria-hidden />{it.name}</span>)}
          <span className="st-legend-ghost"><i aria-hidden />há 1 mês</span>
        </p>
      </div>

      {read && <p className={`st-read is-${read.tone}`}><span aria-hidden>▍</span>{read.text}</p>}

      {/* Painel do mercado escolhido */}
      <div className="st-deck" id={`${uid}-panel`} role="tabpanel" aria-labelledby={cur.g ? `${uid}-tab-${cur.key}` : undefined}>
        {cur.g ? <Deck key={cur.key} it={cur as TerminalItem & { g: Gauge }} /> : (
          <p className="dim">{cur.name}: fonte fora do ar agora ({cur.source}). Não mostramos número estimado.</p>
        )}
      </div>
      {items.filter((i) => !i.g).map((i) => (
        <p key={i.key} className="st-off dim">{i.name}: fonte fora do ar agora ({i.source}). Não mostramos número estimado; tente de novo em alguns minutos.</p>
      ))}
    </div>
  );
}

function Deck({ it }: { it: TerminalItem & { g: Gauge } }) {
  const g = it.g;
  const color = ZONE_COLOR[g.zone];
  const scored = g.components.filter((c) => Number.isFinite(c.score));
  const hist = g.history;
  const vals = hist.map((h) => h.v);
  const ext = g.sourceUrl.startsWith("http");
  return (
    <div className="st-grid" style={{ ["--zc" as string]: color, ["--mc" as string]: MARKET_COLOR[it.key] }}>
      <section className="st-readout" aria-label="Leitura atual">
        <span className="st-name">{g.title} <small>{g.subtitle}</small></span>
        <strong className="st-big"><Count to={g.score} /></strong>
        <span className="st-zone">{g.zone}</span>
        {g.previous.length > 0 && (
          <dl className="st-deltas">
            {g.previous.map((p) => {
              const d = Math.round(g.score) - Math.round(p.score);
              return (
                <div key={p.label}>
                  <dt>{p.label}</dt>
                  <dd><span style={{ color: ZONE_COLOR[zoneOf(p.score)] }}>{Math.round(p.score)}</span>
                    <em className={d > 0 ? "up" : d < 0 ? "down" : ""}>{d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : "="}</em></dd>
                </div>
              );
            })}
          </dl>
        )}
        <p className="st-src">
          {ext ? <a href={g.sourceUrl} target="_blank" rel="noopener noreferrer">{g.source}</a> : <a href={g.sourceUrl}>{g.source}</a>}
          {" · "}{fmtWhen(g.asOf)}{g.of ? ` · ${g.components.length}/${g.of} componentes` : ""}
        </p>
      </section>

      <section className="st-tug" aria-label="Componentes do índice">
        <div className="st-tug-head" aria-hidden><span>◀ medo</span><span>{scored.length ? "o que puxa o índice" : "metodologia"}</span><span>ganância ▶</span></div>
        {scored.length ? (
          <ul>
            {scored.map((c, i) => {
              const d = (c.score - 50) / 50;
              return (
                <li key={c.id} style={{ ["--d" as string]: Math.abs(d), ["--cc" as string]: ZONE_COLOR[zoneOf(c.score)], ["--i" as string]: i }}>
                  <span className="st-c-l" title={c.hint}>{c.label}</span>
                  <span className={`st-c-bar ${d < 0 ? "is-l" : "is-r"}`} role="img" aria-label={`${c.label}: ${Math.round(c.score)} de 100, ${zoneOf(c.score)}`}><i /></span>
                  <span className="st-c-v">{Math.round(c.score)}</span>
                  <small className="st-c-h">{c.value !== zoneOf(c.score) ? `${c.value} · ` : ""}{c.hint}</small>
                </li>
              );
            })}
          </ul>
        ) : (
          <>
            <p className="st-tug-note">A fonte publica só o índice final. O cálculo dela combina:</p>
            <ul className="st-weights">
              {g.components.map((c) => (
                <li key={c.id} style={{ ["--w" as string]: parseFloat(c.value) / 25 }}>
                  <span>{c.label}</span><i aria-hidden /><b>{c.value}</b><small>{c.hint}</small>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="st-tape" aria-label="Histórico">
        {hist.length > 1 ? (
          <>
            <div className="st-code" role="img" aria-label={`Histórico de ${hist.length} registros: mínimo ${Math.round(Math.min(...vals))}, máximo ${Math.round(Math.max(...vals))}, atual ${Math.round(g.score)}`}>
              {hist.map((h, i) => (
                <i key={h.t} title={`${fmtDay(h.t)}: ${Math.round(h.v)}`}
                  style={{ height: `${Math.max(4, h.v)}%`, background: ZONE_COLOR[zoneOf(h.v)], ["--i" as string]: i }} />
              ))}
              <span className="st-mid" aria-hidden />
            </div>
            <div className="st-tape-foot">
              <span>{fmtDay(hist[0].t)}</span>
              <span>mín {Math.round(Math.min(...vals))} · méd {Math.round(vals.reduce((s, v) => s + v, 0) / vals.length)} · máx {Math.round(Math.max(...vals))}</span>
              <span>{fmtDay(hist.at(-1)!.t)}</span>
            </div>
          </>
        ) : (
          <p className="st-tape-empty">O histórico deste termômetro é gravado pela Monixing a cada pregão, com todos os componentes. A fita aparece a partir do segundo registro.</p>
        )}
      </section>
    </div>
  );
}
