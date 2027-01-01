"use client";

import { useMemo, useState } from "react";
import { compoundInterest } from "@/lib/finance";
import { fmtBRL, fmtBRLCompact, fmtPct } from "@/lib/format";
import { useMoneyInput } from "./useMoneyInput";
import { IR5, IR5_CURTO } from "@/lib/ir-isentos";

const W = 640;
const H = 280;
const PAD = { top: 16, right: 16, bottom: 32, left: 64 };

const SERIES = [
  { key: "gross", label: "Patrimônio bruto", color: "var(--viz-1)" },
  { key: "invested", label: "Total aportado", color: "var(--viz-2)" },
] as const;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

export function CompoundSimulator({ defaultRate, defaultInflation, rateSource }: {
  defaultRate: number | null;
  defaultInflation: number | null;
  rateSource: string;
}) {
  const [initial, setInitial] = useState(5000);
  const [monthly, setMonthly] = useState(500);
  const [rate, setRate] = useState(defaultRate ?? 10);
  const [years, setYears] = useState(10);
  const [inflation, setInflation] = useState(defaultInflation ?? 4);
  const [tax, setTax] = useState<"regressivo" | "isento" | "isento2027">("regressivo");
  const iniMoney = useMoneyInput({ value: initial, onChange: (v) => setInitial(v ?? 0), min: 0, step: 100 });
  const monMoney = useMoneyInput({ value: monthly, onChange: (v) => setMonthly(v ?? 0), min: 0, step: 50 });
  const [hover, setHover] = useState<number | null>(null);

  const r = useMemo(
    () => compoundInterest({ initial, monthly, annualRate: rate / 100, months: Math.round(years * 12), annualInflation: inflation / 100, tax: tax === "isento2027" ? IR5 : tax }),
    [initial, monthly, rate, years, inflation, tax],
  );

  const points = r.yearly;
  const maxY = niceMax(Math.max(...points.map((p) => p.gross)));
  const maxX = points.at(-1)!.month || 1;
  const x = (m: number) => PAD.left + (m / maxX) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / maxY) * (H - PAD.top - PAD.bottom);
  const path = (k: "gross" | "invested") => points.map((p, i) => `${i ? "L" : "M"}${x(p.month).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * maxY);
  const xStep = Math.max(1, Math.ceil(points.length / 8));

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(x(p.month) - px) < Math.abs(x(points[best].month) - px)) best = i; });
    setHover(best);
  }

  const hp = hover !== null ? points[hover] : null;

  return (
    <div className="split">
      <div className="card">
        <h2 className="h3">Parâmetros</h2>
        <div className="grid grid-2" style={{ gap: 12 }}>
          <div className="field"><label htmlFor="cs-i">Aporte inicial (R$)</label>
            <input id="cs-i" {...iniMoney} /></div>
          <div className="field"><label htmlFor="cs-m">Aporte mensal (R$)</label>
            <input id="cs-m" {...monMoney} /></div>
          <div className="field"><label htmlFor="cs-r">Taxa (% a.a.)</label>
            <input id="cs-r" type="number" min={0} max={100} step={0.1} value={rate} onChange={(e) => setRate(Math.min(100, Math.max(0, +e.target.value || 0)))} /></div>
          <div className="field"><label htmlFor="cs-y">Prazo (anos)</label>
            <input id="cs-y" type="number" min={1} max={50} step={1} value={years} onChange={(e) => setYears(Math.min(50, Math.max(1, +e.target.value || 1)))} /></div>
          <div className="field"><label htmlFor="cs-inf">Inflação (% a.a.)</label>
            <input id="cs-inf" type="number" min={0} max={50} step={0.1} value={inflation} onChange={(e) => setInflation(Math.min(50, Math.max(0, +e.target.value || 0)))} /></div>
          <div className="field"><label htmlFor="cs-t">Imposto de renda</label>
            <select id="cs-t" value={tax} onChange={(e) => setTax(e.target.value as "regressivo" | "isento" | "isento2027")}>
              <option value="regressivo">Tabela regressiva</option>
              <option value="isento">LCI/LCA emitida e integralizada até 31/12/2026 (isenta)</option>
              <option value="isento2027">LCI/LCA emitida ou integralizada a partir de 2027 (IR de 5%)</option>
            </select></div>
        </div>
        <p className="dim">{rateSource}</p>
      </div>

      <div className="card">
        <div className="grid grid-3" style={{ gap: 12, marginBottom: 16 }}>
          <div className="stat"><div className="stat-label">Valor líquido</div><div className="stat-value" style={{ fontSize: "1.4rem" }}>{fmtBRL(r.netValue)}</div><div className="stat-foot">após IR de {fmtBRL(r.tax)}</div></div>
          <div className="stat"><div className="stat-label">Valor real (R$ de hoje)</div><div className="stat-value" style={{ fontSize: "1.4rem" }}>{fmtBRL(r.realNetValue)}</div><div className="stat-foot">taxa real {fmtPct((r.realAnnualRate ?? 0) * 100)} a.a. (antes do IR)</div></div>
          <div className="stat"><div className="stat-label">Total aportado</div><div className="stat-value" style={{ fontSize: "1.4rem" }}>{fmtBRL(r.invested)}</div><div className="stat-foot">valor bruto {fmtBRL(r.grossValue)}</div></div>
        </div>

        <h2 className="h3" style={{ fontSize: "1rem" }}>Evolução do patrimônio (bruto, antes do IR)</h2>
        <div className="legend" style={{ marginBottom: 8 }}>
          {SERIES.map((s) => <span key={s.key} className="legend-item"><span className="swatch" style={{ background: s.color }} />{s.label}</span>)}
        </div>
        <div className="chart-wrap">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Gráfico da evolução do patrimônio bruto e do total aportado por ano"
            onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" />
                <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--text-dim)">{fmtBRLCompact(t)}</text>
              </g>
            ))}
            {points.map((p, i) => i % xStep === 0 || i === points.length - 1 ? (
              <text key={p.month} x={x(p.month)} y={H - 10} textAnchor="middle" fontSize="11" fill="var(--text-dim)">
                {p.month === 0 ? "Hoje" : `${Math.round(p.month / 12)}a`}
              </text>
            ) : null)}
            <path d={path("invested")} fill="none" stroke="var(--viz-2)" strokeWidth={2} strokeLinejoin="round" />
            <path d={path("gross")} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeLinejoin="round" />
            <text x={x(maxX) - 4} y={y(points.at(-1)!.gross) - 8} textAnchor="end" fontSize="11" fill="var(--text-muted)">Patrimônio</text>
            <text x={x(maxX) - 4} y={y(points.at(-1)!.invested) + 16} textAnchor="end" fontSize="11" fill="var(--text-muted)">Aportado</text>
            {hp && (
              <g>
                <line x1={x(hp.month)} x2={x(hp.month)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--text-dim)" strokeDasharray="3 3" />
                <circle cx={x(hp.month)} cy={y(hp.gross)} r={5} fill="var(--viz-1)" stroke="var(--surface)" strokeWidth={2} />
                <circle cx={x(hp.month)} cy={y(hp.invested)} r={5} fill="var(--viz-2)" stroke="var(--surface)" strokeWidth={2} />
              </g>
            )}
          </svg>
          {hp && (
            <div className="chart-tooltip" style={{ left: `${(x(hp.month) / W) * 100}%`, top: `${(y(hp.gross) / H) * 100}%` }}>
              <strong>{hp.month === 0 ? "Hoje" : `Ano ${Math.round(hp.month / 12)}`}</strong>
              <div className="row"><span className="k"><span className="swatch" style={{ background: "var(--viz-1)" }} />Patrimônio bruto</span><span>{fmtBRL(hp.gross)}</span></div>
              <div className="row"><span className="k"><span className="swatch" style={{ background: "var(--viz-2)" }} />Total aportado</span><span>{fmtBRL(hp.invested)}</span></div>
            </div>
          )}
        </div>

        <details style={{ marginTop: 16 }}>
          <summary className="muted" style={{ cursor: "pointer" }}>Ver tabela e premissas do cálculo</summary>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Evolução ano a ano" style={{ marginTop: 12 }}>
            <table>
              <thead><tr><th>Ano</th><th className="num">Total aportado</th><th className="num">Patrimônio bruto</th></tr></thead>
              <tbody>{points.map((p) => (
                <tr key={p.month}><td>{p.month === 0 ? "Hoje" : (p.month / 12).toFixed(p.month % 12 ? 1 : 0)}</td><td className="num">{fmtBRL(p.invested)}</td><td className="num">{fmtBRL(p.gross)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <ul className="dim" style={{ paddingLeft: "1.2em", marginTop: 12 }}>
            {r.assumptions.map((a) => <li key={a}>{a}</li>)}
          </ul>
        </details>
        <p className="dim" style={{ marginTop: 12 }}>Simulação com taxa constante. Não é promessa de rentabilidade futura. {IR5_CURTO}.</p>
      </div>
    </div>
  );
}
