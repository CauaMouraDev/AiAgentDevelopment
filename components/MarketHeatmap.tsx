"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { fmtBRL, fmtBRLCompact } from "@/lib/format";

/**
 * Mapa do mercado: blocos do tamanho do valor de mercado, coloridos pela variação do dia.
 * Adaptado do componente "Market Heatmap" (ssych ui, 21st.dev): sem Tailwind nem framer-motion,
 * em português, com valores em reais e ocupando toda a largura disponível.
 */

export type HeatmapItem = {
  sym: string;
  name: string;
  sector: string | null;
  cap: number; // valor de mercado em R$
  chg: number; // variação do dia em %
  price: number;
};

type Tile = { x: number; y: number; w: number; h: number; co: HeatmapItem };

function worst(row: number[], side: number, area: number) {
  const max = Math.max(...row);
  const min = Math.min(...row);
  const s2 = area * area;
  const l2 = side * side;
  return Math.max((l2 * max) / s2, s2 / (l2 * min));
}

/** Treemap "squarified": áreas proporcionais ao valor de mercado, linhas ao longo do lado menor. */
function squarify(cos: HeatmapItem[], w: number, h: number): Tile[] {
  const total = cos.reduce((s, c) => s + c.cap, 0);
  const scale = (w * h) / total;
  const items = cos.map((c) => ({ area: c.cap * scale, co: c }));
  const out: Tile[] = [];
  let rx = 0, ry = 0, rw = w, rh = h, idx = 0;
  while (idx < items.length) {
    const side = Math.min(rw, rh);
    const row = [items[idx].area];
    const rowCos = [items[idx].co];
    let rowArea = items[idx].area;
    let k = idx + 1;
    while (k < items.length) {
      const nxt = rowArea + items[k].area;
      if (worst([...row, items[k].area], side, nxt) > worst(row, side, rowArea)) break;
      row.push(items[k].area);
      rowCos.push(items[k].co);
      rowArea = nxt;
      k++;
    }
    if (rw >= rh) {
      const colW = rowArea / rh;
      let cy = ry;
      row.forEach((a, j) => {
        const th = a / colW;
        out.push({ x: rx, y: cy, w: colW, h: th, co: rowCos[j] });
        cy += th;
      });
      rx += colW;
      rw -= colW;
    } else {
      const rowH = rowArea / rw;
      let cx = rx;
      row.forEach((a, j) => {
        const tw = a / rowH;
        out.push({ x: cx, y: ry, w: tw, h: rowH, co: rowCos[j] });
        cx += tw;
      });
      ry += rowH;
      rh -= rowH;
    }
    idx = k;
  }
  return out;
}

const GREEN = "var(--good)";
const RED = "var(--bad)";
/** Escala divergente: a cor diz a direção, a intensidade diz o tamanho (satura em ±3%). */
const tileFill = (chg: number) =>
  `color-mix(in srgb, ${chg >= 0 ? GREEN : RED} ${Math.round(Math.min(Math.abs(chg) / 3, 1) * 48 + 9)}%, var(--surface))`;
const signed = (v: number, digits = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(digits).replace(".", ",")}%`;

const TIP_W = 190;
const TIP_GAP = 8;

function place(t: Tile, h: number, mapW: number, mapH: number) {
  const cx = Math.max(0, Math.min(mapW - TIP_W, t.x + t.w / 2 - TIP_W / 2));
  const cy = Math.max(0, Math.min(mapH - h, t.y + t.h / 2 - h / 2));
  const above = t.y - TIP_GAP - h;
  if (above >= 0) return { left: cx, top: above };
  const below = t.y + t.h + TIP_GAP;
  if (below + h <= mapH) return { left: cx, top: below };
  const right = t.x + t.w + TIP_GAP;
  if (right + TIP_W <= mapW) return { left: right, top: cy };
  const left = t.x - TIP_GAP - TIP_W;
  if (left >= 0) return { left, top: cy };
  return { left: t.x < mapW / 2 ? mapW - TIP_W : 0, top: t.y < mapH / 2 ? mapH - h : 0 };
}

export function MarketHeatmap({ data, title, updatedAt }: { data: HeatmapItem[]; title: string; updatedAt: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const [pin, setPin] = useState<string | null>(null);
  const hot = pin ?? hover;

  const boxRef = useRef<HTMLDivElement>(null);
  const [mapW, setMapW] = useState(1100);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setMapW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const mapH = Math.max(380, Math.round(mapW * 0.46));
  const tiles = useMemo(() => squarify([...data].sort((a, b) => b.cap - a.cap), mapW, mapH), [data, mapW, mapH]);
  const hotTile = tiles.find((t) => t.co.sym === hot);

  const tipRef = useRef<HTMLDivElement>(null);
  const [tipH, setTipH] = useState(86);
  useLayoutEffect(() => {
    if (tipRef.current) setTipH(tipRef.current.offsetHeight);
  }, [hot]);
  const tip = hotTile ? place(hotTile, tipH, mapW, mapH) : null;

  const up = data.filter((d) => d.chg > 0).length;
  const down = data.filter((d) => d.chg < 0).length;

  return (
    <div className="heatmap">
      <div className="heatmap-head">
        <span>{title}</span>
        <span className="dim">
          <span className="up">{up} em alta</span> · <span className="down">{down} em queda</span> · tamanho = valor de mercado
        </span>
      </div>

      <div
        ref={boxRef}
        className="heatmap-box"
        tabIndex={0}
        role="group"
        aria-label={`${title}. Use as setas para ler cada empresa e Enter para fixar.`}
        onFocus={() => setHover((h) => h ?? pin ?? tiles[0]?.co.sym ?? null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          const at = tiles.findIndex((t) => t.co.sym === hot);
          const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
          if (step) {
            e.preventDefault();
            setPin(null);
            setHover(tiles[(at + step + tiles.length) % tiles.length].co.sym);
          } else if ((e.key === "Enter" || e.key === " ") && hot) {
            e.preventDefault();
            setPin((p) => (p === hot ? null : hot));
          } else if (e.key === "Escape") {
            setPin(null);
            setHover(null);
          }
        }}
      >
        <svg
          width={mapW}
          height={mapH}
          viewBox={`0 0 ${mapW} ${mapH}`}
          role="img"
          aria-label={`${title}: ${tiles.length} empresas, tamanho pelo valor de mercado e cor pela variação do dia`}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setHover(null);
          }}
        >
          {tiles.map((t, i) => {
            const on = hot === t.co.sym;
            const pinned = pin === t.co.sym;
            const dim = hot !== null && !on;
            const big = t.w > 70 && t.h > 40;
            const mid = !big && t.w > 44 && t.h > 32;
            const label = `${t.co.sym} (${t.co.name}): ${signed(t.co.chg, 2)}`;
            return (
              <g
                key={t.co.sym}
                className="heat-tile"
                style={{ opacity: dim ? 0.45 : 1, animationDelay: `${i * 18}ms` }}
                onPointerEnter={() => {
                  if (!pin) setHover(t.co.sym);
                }}
                onClick={() => setPin((p) => (p === t.co.sym ? null : t.co.sym))}
              >
                <rect
                  x={t.x + 1}
                  y={t.y + 1}
                  width={Math.max(0, t.w - 2)}
                  height={Math.max(0, t.h - 2)}
                  rx={4}
                  fill={tileFill(t.co.chg)}
                  stroke={on ? (t.co.chg >= 0 ? GREEN : RED) : "rgba(159, 176, 201, 0.12)"}
                  strokeWidth={pinned ? 2 : on ? 1.5 : 1}
                  strokeDasharray={pinned ? "4 3" : undefined}
                />
                <title>{label}</title>
                {/* O espaço no fim de cada texto evita que leitores de texto juntem os códigos ("CMIG4EGIE3"). */}
                {big ? (
                  <>
                    <text x={t.x + 10} y={t.y + 22} className="heat-sym">{`${t.co.sym} `}</text>
                    <text x={t.x + 10} y={t.y + 38} className="heat-chg">{`${signed(t.co.chg)} `}</text>
                  </>
                ) : mid ? (
                  <>
                    <text x={t.x + t.w / 2} y={t.y + t.h / 2 - 2} textAnchor="middle" className="heat-small">{`${t.co.sym} `}</text>
                    <text x={t.x + t.w / 2} y={t.y + t.h / 2 + 10} textAnchor="middle" className="heat-small heat-small-chg">{`${signed(t.co.chg)} `}</text>
                  </>
                ) : (
                  t.w > 34 &&
                  t.h > 18 && (
                    <text x={t.x + t.w / 2} y={t.y + t.h / 2 + 4} textAnchor="middle" className="heat-small">
                      {`${t.co.sym} `}
                    </text>
                  )
                )}
              </g>
            );
          })}
        </svg>

        {/* Lista completa em texto, para leitor de tela e para quem copia a página: código, nome e variação de cada empresa. */}
        <ul className="sr-only">
          {[...data].sort((a, b) => b.cap - a.cap).map((d) => (
            <li key={d.sym}>{`${d.sym} (${d.name}): ${signed(d.chg, 2)} no dia`}</li>
          ))}
        </ul>

        {hotTile && tip && (
          <div ref={tipRef} role="status" className="heat-tip" style={{ width: TIP_W, left: tip.left, top: tip.top }}>
            <div className="heat-tip-row">
              <strong>{hotTile.co.sym}</strong>
              <strong className={hotTile.co.chg >= 0 ? "up" : "down"}>{signed(hotTile.co.chg, 2)}</strong>
            </div>
            <div className="dim">{hotTile.co.name}{hotTile.co.sector ? ` · ${hotTile.co.sector}` : ""}</div>
            <div className="heat-tip-row dim">
              <span>{fmtBRL(hotTile.co.price)}</span>
              <span>{fmtBRLCompact(hotTile.co.cap)}</span>
            </div>
          </div>
        )}
      </div>

      <div className="heatmap-foot">
        <div className="heat-scale" aria-hidden>
          <span>−3%</span>
          <i />
          <span>+3%</span>
        </div>
        <span className="dim">{updatedAt} · valor de mercado: brapi.dev · variação de preço não é recomendação.</span>
      </div>
    </div>
  );
}
