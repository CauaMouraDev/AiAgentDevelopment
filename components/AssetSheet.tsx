"use client";

import { FALLBACK_RATES } from "@/lib/finance";
import { useEffect, useState } from "react";
import { AssetDossier } from "./AssetDossier";
import type { PerfResponse } from "@/app/api/carteira/desempenho/route";
import { scoreFii, scoreStock, type Cell, type FiiData, type StockData } from "@/lib/fundamentals-score";

type Ativos = { stocks: Record<string, StockData>; fiis: Record<string, FiiData>; sources: Array<{ id: string; label: string; url: string; ok: boolean }> };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(2).replace(".", ",")}%`);
const tone = (v: number | null | undefined) => (v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "");
const DOT = { good: "bom", mid: "neutro", bad: "ruim", na: "não se aplica" } as const;

function Chart({ data }: { data: number[] }) {
  if (data.length < 3) return null;
  const W = 520, H = 120, min = Math.min(...data), max = Math.max(...data);
  const x = (i: number) => (i / (data.length - 1)) * W, y = (v: number) => 6 + (1 - (v - min) / (max - min || 1)) * (H - 12);
  const d = data.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const up = data.at(-1)! >= data[0];
  return (
    <svg className={`as-chart ${up ? "up" : "down"}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Preço em 1 ano: de ${brl(data[0])} a ${brl(data.at(-1)!)}`} preserveAspectRatio="none">
      <path d={`${d}L${W},${H}L0,${H}Z`} className="as-area" />
      <path d={d} className="as-line" pathLength={1} />
    </svg>
  );
}

function Cells({ cells }: { cells: Cell[] }) {
  return (
    <>
    <dl className="as-cells">
      {cells.map((c) => (
        <div key={c.key} className={`as-cell is-${c.dot}`} title={c.why}>
          <dt>{c.label}</dt>
          <dd><i aria-hidden />{c.value}<span className="sr-only"> ({DOT[c.dot]})</span></dd>
        </div>
      ))}
    </dl>
    <details className="as-why">
      <summary>Critérios de leitura</summary>
      <ul>{cells.map((c) => <li key={c.key}><strong>{c.label}:</strong> {c.why}</li>)}</ul>
    </details>
    </>
  );
}

/** Ficha técnica de um ativo da B3: preço, desempenho, risco e fundamentos com critério de leitura. */
export function AssetSheet({ symbol }: { symbol: string }) {
  const [perf, setPerf] = useState<PerfResponse | null>(null);
  const [fund, setFund] = useState<Ativos | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [more, setMore] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    const t = encodeURIComponent(symbol);
    Promise.all([
      fetch(`/api/carteira/desempenho?rv=${t}`, { signal: ctl.signal }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/carteira/ativos?t=${t}`, { signal: ctl.signal }).then((r) => (r.ok ? r.json() : null)),
    ]).then(([p, f]) => { setPerf(p); setFund(f); setState(p || f ? "ok" : "error"); }).catch(() => { if (!ctl.signal.aborted) setState("error"); });
    return () => ctl.abort();
  }, [symbol]);

  if (state === "loading") return <p className="dim as-wait" role="status">Carregando a ficha de {symbol}...</p>;
  if (state === "error") return <p className="down" role="status">Não foi possível carregar a ficha agora. Tente de novo em instantes.</p>;

  const a = perf?.assets[symbol];
  const s = fund?.stocks[symbol], f = fund?.fiis[symbol];
  const cdi = (perf?.macro.cdi?.v ?? FALLBACK_RATES.cdi) / 100;
  const st = s ? scoreStock(s) : null, fi = f ? scoreFii(f, cdi) : null;
  const pos = a && a.w52High != null && a.w52Low != null && a.w52High > a.w52Low ? (a.price - a.w52Low) / (a.w52High - a.w52Low) : null;

  return (
    <div className="as">
      {a ? (
        <div className="as-top">
          <div className="as-perf">
            <div className="as-kpis">
              <div><span>Preço</span><strong>{brl(a.price)}</strong><small>{new Date(a.time).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small></div>
              <div><span>Dia</span><strong className={tone(a.day)}>{pct(a.day)}</strong></div>
              <div><span>1 mês</span><strong className={tone(a.m1)}>{pct(a.m1)}</strong></div>
              <div><span>3 meses</span><strong className={tone(a.m3)}>{pct(a.m3)}</strong></div>
              <div><span>12 meses</span><strong className={tone(a.m12)}>{pct(a.m12)}</strong></div>
              <div><span>Total 12 meses</span><strong className={tone(a.tr12)}>{pct(a.tr12)}</strong><small>preço + proventos</small></div>
              <div><span>No ano</span><strong className={tone(a.ytd)}>{pct(a.ytd)}</strong></div>
              <div><span>DY 12 meses</span><strong>{a.dy12 != null ? `${a.dy12.toFixed(2).replace(".", ",")}%` : "—"}</strong><small>{a.div12 ? `${brl(a.div12)} em proventos` : ""}</small></div>
              <div><span>Vol. anual (3m)</span><strong>{a.vol != null ? `${a.vol.toFixed(1).replace(".", ",")}%` : "—"}</strong></div>
              <div><span>Na faixa de 52 sem.</span><strong>{pos != null ? `${Math.round(pos * 100)}%` : "—"}</strong><small>{a.w52Low != null && a.w52High != null ? `${brl(a.w52Low)} – ${brl(a.w52High)}` : ""}</small></div>
            </div>
            <Chart data={a.spark} />
          </div>
        </div>
      ) : <p className="dim">Cotação histórica indisponível para este código agora.</p>}

      {st && s && (
        <>
          <p className="as-h">Fundamentos {s.sector ? <span className="dim">· {s.sector}{s.segment ? ` · ${s.segment}` : ""}</span> : null}
            <span className={`as-verdict is-${st.verdict}`}>{st.good} bons · {st.bad} ruins de {st.rated} critérios</span></p>
          <Cells cells={st.cells} />
          <div className="as-fair">
            {st.graham && <span>Graham: <strong>{brl(st.graham)}</strong> <small className={tone(st.graham - (s.price ?? 0))}>{pct(s.price ? (st.graham / s.price - 1) * 100 : null)}</small></span>}
            {st.bazin && <span>Bazin (DY 6%): <strong>{brl(st.bazin)}</strong> <small className={tone(st.bazin - (s.price ?? 0))}>{pct(s.price ? (st.bazin / s.price - 1) * 100 : null)}</small></span>}
            <span className="dim">Preços-teto de referência, não alvo de preço.</span>
          </div>
        </>
      )}
      {fi && f && (
        <>
          <p className="as-h">Indicadores do fundo {f.segmento ? <span className="dim">· {f.segmento} · {fi.tijolo ? "tijolo" : "papel ou fundo de fundos"}</span> : null}
            <span className={`as-verdict is-${fi.verdict}`}>{fi.good} bons · {fi.bad} ruins de {fi.rated} critérios</span></p>
          <Cells cells={fi.cells} />
        </>
      )}
      {!st && !fi && <p className="dim">Sem indicadores fundamentalistas para este código (ETFs e BDRs não têm balanço próprio na B3).</p>}

      <details className="as-more" onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) setMore(true); }}>
        <summary>Ficha completa: balanço, resultados, proventos e documentos</summary>
        {more && <AssetDossier symbol={symbol} />}
      </details>
      <p className="as-src dim">
        Preços: B3 via Yahoo Finance (atraso de até 15 min).{fund?.sources?.length ? <> Fundamentos: {fund.sources.filter((x) => x.ok).map((x) => x.label).join(", ")}.</> : null} Passe o mouse sobre um indicador para ver o critério. Educativo, não é recomendação.
      </p>
    </div>
  );
}
