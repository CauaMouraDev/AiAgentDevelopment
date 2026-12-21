"use client";

import { useMemo, useState } from "react";
import { formatMoneyTyping } from "@/lib/money";
import { FALLBACK_RATES } from "@/lib/finance";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const short = (v: number) => (v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mi` : v >= 1e3 ? `R$ ${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : brl(v));
const MAX_GOAL = 1_000_000_000;
/** "1.500.000", "1,5 mi", "300 mil", "2mi" → número */
function parseGoal(raw: string) {
  const t = raw.toLowerCase().replace(/r\$|\s/g, "");
  const mult = /milh|mi$/.test(t) ? 1e6 : /(mil|k)$/.test(t) ? 1e3 : 1;
  const n = t.replace(/[a-zçõ]+$/g, "");
  const v = mult === 1 ? Number(n.replace(/\./g, "").replace(",", ".")) : Number(n.replace(",", "."));
  return Number.isFinite(v) ? Math.round(v * mult) : NaN;
}

const GOALS = [100_000, 500_000, 1_000_000, 2_000_000];

/**
 * Simulador de metas: quanto tempo até chegar lá com um aporte mensal.
 * O gráfico se redesenha a cada mudança e marca 25%, 50%, 75% e 100% da meta.
 */
export function GoalSimulator({ cdi, ipca }: { cdi: number | null; ipca: number | null }) {
  const [goal, setGoal] = useState(1_000_000);
  const [goalText, setGoalText] = useState("");
  const custom = !GOALS.includes(goal);
  const [initial, setInitial] = useState(10_000);
  const [monthly, setMonthly] = useState(2_000);
  const [rate, setRate] = useState(Math.round((cdi ?? FALLBACK_RATES.cdi) * 10) / 10);
  const [real, setReal] = useState(false);

  const sim = useMemo(() => {
    // Em "valores de hoje", usa a taxa real (acima do IPCA) em vez da nominal
    const r = real && ipca != null ? (1 + rate / 100) / (1 + ipca / 100) - 1 : rate / 100;
    const i = Math.pow(1 + r, 1 / 12) - 1;
    const bal: number[] = [initial];
    let m = 0;
    while (bal[m] < goal && m < 1200) { bal.push(bal[m] * (1 + i) + monthly); m++; }
    const reached = bal[m] >= goal;
    const months = Math.max(m, 12);
    while (bal.length <= months) bal.push(bal[bal.length - 1] * (1 + i) + monthly);
    return { bal, months, reached, m, invested: initial + monthly * m, r };
  }, [goal, initial, monthly, rate, real, ipca]);

  const W = 360, H = 170, L = 8, R = 8, T = 12, B = 18;
  const n = sim.months;
  const maxY = Math.max(goal, sim.bal[n]) * 1.05;
  const X = (k: number) => L + (k / n) * (W - L - R);
  const Y = (v: number) => T + (1 - v / maxY) * (H - T - B);
  const line = sim.bal.slice(0, n + 1).map((v, k) => `${k ? "L" : "M"}${X(k).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");
  const inv = `M${X(0)} ${Y(initial).toFixed(1)} L${X(n)} ${Y(initial + monthly * n).toFixed(1)}`;
  const marks = [0.25, 0.5, 0.75, 1].map((p) => {
    const k = sim.bal.findIndex((v) => v >= goal * p);
    return k < 0 ? null : { p, k, x: X(k), y: Y(sim.bal[k]) };
  }).filter(Boolean) as Array<{ p: number; k: number; x: number; y: number }>;
  const key = `${goal}-${initial}-${monthly}-${rate}-${real}`;
  const years = Math.floor(sim.m / 12), mo = sim.m % 12;

  return (
    <div className="goal">
      <div className="goal-goals" role="group" aria-label="Meta">
        {GOALS.map((g) => <button key={g} type="button" className={g === goal ? "on" : ""} aria-pressed={g === goal} onClick={() => { setGoal(g); setGoalText(""); }}>{short(g)}</button>)}
        <label className={`goal-custom${custom ? " on" : ""}`}>
          <span>Outra meta</span>
          <span className="goal-custom-box">R$
            <input inputMode="decimal" placeholder="ex.: 750.000" value={goalText} aria-describedby="goal-custom-h"
              onChange={(e) => {
                const typed = e.target.value.replace(/[^\d.,a-zA-Zç ]/g, "");
                // Só números: formata como moeda na hora (750000 → 750.000). Com "mil" ou "mi", deixa como digitado.
                const raw = /[a-zA-Zç]/.test(typed) ? typed : formatMoneyTyping(typed, 2);
                setGoalText(raw);
                const v = parseGoal(raw);
                if (v >= 1000 && v <= MAX_GOAL) setGoal(v);
              }}
              onBlur={() => { if (custom) setGoalText(goal.toLocaleString("pt-BR")); }} />
          </span>
          <small id="goal-custom-h" className="sr-only">Digite qualquer valor a partir de R$ 1.000. Aceita, por exemplo, 750.000, 1,5 mi ou 300 mil.</small>
        </label>
      </div>
      <div className="goal-ctrls">
        <label><span>Aporte mensal <b>{brl(monthly)}</b></span>
          <input type="range" min={100} max={20000} step={100} value={monthly} onChange={(e) => setMonthly(+e.target.value)} /></label>
        <label><span>Valor inicial <b>{brl(initial)}</b></span>
          <input type="range" min={0} max={500000} step={5000} value={initial} onChange={(e) => setInitial(+e.target.value)} /></label>
        <label><span>Taxa <b>{rate.toFixed(1).replace(".", ",")}% a.a.</b>{cdi != null && <button type="button" className="goal-link" onClick={() => setRate(Math.round(cdi * 10) / 10)}>usar CDI</button>}</span>
          <input type="range" min={2} max={20} step={0.1} value={rate} onChange={(e) => setRate(+e.target.value)} /></label>
        {ipca != null && (
          <label className="goal-check"><input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} /> Em valores de hoje (desconta IPCA de {ipca.toFixed(2).replace(".", ",")}%)</label>
        )}
      </div>
      <div className="goal-out" aria-live="polite">
        {sim.reached ? (
          <><strong className="goal-time" key={key}>{years > 0 && `${years} ano${years > 1 ? "s" : ""}`}{years > 0 && mo > 0 && " e "}{mo > 0 && `${mo} ${mo > 1 ? "meses" : "mês"}`}{sim.m === 0 && "já chegou"}</strong>
            <span className="dim">até {brl(goal)} · você aporta {brl(sim.invested)}, os juros fazem {brl(Math.max(0, goal - sim.invested))}</span></>
        ) : <strong className="goal-time">mais de 100 anos</strong>}
      </div>
      <svg className="goal-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Evolução do patrimônio até a meta de ${brl(goal)}`}>
        <line x1={L} x2={W - R} y1={Y(goal)} y2={Y(goal)} className="goal-target" />
        <text x={L} y={Y(goal) - 4} className="goal-ax">meta {short(goal)}</text>
        <path d={inv} className="goal-inv" />
        <g key={key}>
          <path d={`${line} L${X(n)} ${H - B} L${X(0)} ${H - B} Z`} className="goal-area" />
          <path d={line} pathLength={1} className="goal-line" />
          {marks.map((mk, i) => (
            <g key={mk.p} className="goal-mark" style={{ animationDelay: `${0.25 + (mk.k / n) * 0.9 + i * 0.02}s` }}>
              <circle cx={mk.x} cy={mk.y} r={mk.p === 1 ? 5 : 3.2} />
              <text x={mk.x} y={mk.y - 9} textAnchor={mk.x > W - R - 24 ? "end" : "middle"} className="goal-ax">{mk.p * 100}%</text>
            </g>
          ))}
        </g>
        <text x={L} y={H - 4} className="goal-ax">hoje</text>
        <text x={W - R} y={H - 4} textAnchor="end" className="goal-ax">{(n / 12).toFixed(n % 12 ? 1 : 0).replace(".", ",")} anos</text>
      </svg>
      <div className="goal-legend"><span className="l-bal">patrimônio</span><span className="l-inv">dinheiro aportado</span></div>
    </div>
  );
}
