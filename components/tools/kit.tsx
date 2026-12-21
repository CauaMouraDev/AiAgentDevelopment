"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useMoneyInput } from "../useMoneyInput";

// ───────────────────────── Modo simples / avançado ─────────────────────────

type Mode = "simple" | "pro";
const ModeCtx = createContext<{ mode: Mode; setMode: (m: Mode) => void }>({ mode: "simple", setMode: () => {} });
export const useMode = () => useContext(ModeCtx).mode;

export function ModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>("simple");
  useEffect(() => {
    try { if (localStorage.getItem("mx-tools-mode") === "pro") setModeState("pro"); } catch {}
  }, []);
  const setMode = (m: Mode) => {
    setModeState(m);
    try { localStorage.setItem("mx-tools-mode", m); } catch {}
  };
  return <ModeCtx.Provider value={{ mode, setMode }}>{children}</ModeCtx.Provider>;
}

export function ModeSwitch() {
  const { mode, setMode } = useContext(ModeCtx);
  return (
    <div className="mode-switch" role="radiogroup" aria-label="Nível de detalhe das ferramentas"
      onKeyDown={(e) => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        const next = mode === "simple" ? "pro" : "simple";
        setMode(next);
        (e.currentTarget.querySelector(`[data-m="${next}"]`) as HTMLElement | null)?.focus();
      }}>
      {([["simple", "Simples", "Para qualquer pessoa: poucas entradas e a resposta em português claro"],
        ["pro", "Avançado", "Para investidores experientes: mais parâmetros, fórmulas e métricas técnicas"]] as const).map(([m, label, help]) => (
        <button key={m} type="button" role="radio" data-m={m} tabIndex={mode === m ? 0 : -1} aria-checked={mode === m} className={`mode-opt${mode === m ? " is-on" : ""}`} onClick={() => setMode(m)}>
          <strong>{label}</strong><small>{help}</small>
        </button>
      ))}
      <span className="mode-thumb" aria-hidden data-pos={mode} />
    </div>
  );
}

// ───────────────────────── Número animado ─────────────────────────

const motionOff = () =>
  typeof window === "undefined" || document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Mostra um número que desliza até o novo valor quando a entrada muda (como um painel de cotação). */
export function Num({ value, fmt, className }: { value: number; fmt: (v: number) => string; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const raf = useRef(0);
  const [dir, setDir] = useState<"" | "up" | "down">("");
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    const start = from.current;
    if (!Number.isFinite(value) || !Number.isFinite(start) || motionOff() || start === value) {
      from.current = value; setShown(value); return;
    }
    setDir(value > start ? "up" : "down");
    const t0 = performance.now(), dur = 420;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      const v = start + (value - start) * e;
      from.current = v;
      setShown(v);
      if (p < 1) raf.current = requestAnimationFrame(step);
      else { from.current = value; setTimeout(() => setDir(""), 500); }
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [value]);
  return <span className={`num-roll ${dir ? `is-${dir}` : ""} ${className ?? ""}`}>{fmt(shown)}</span>;
}

// ───────────────────────── Entradas ─────────────────────────

/** "1.000,50" → 1000.5 · "0.5" → 0.5 · "1.000" → 1000 */
export function parseBR(raw: string) {
  if (raw.includes(",")) return Number(raw.replace(/\./g, "").replace(",", "."));
  if (/^-?\d+\.\d{1,2}$/.test(raw)) return Number(raw);
  return Number(raw.replace(/\./g, ""));
}

/** Campo em reais: formata como moeda já na digitação (10.000,00). */
function MoneyField({ label, value, onChange, suffix, step = 1, min = 0, max, help }: {
  label: string; value: number; onChange: (v: number) => void; suffix?: string;
  step?: number; min?: number; max?: number; help?: string;
}) {
  const id = useId();
  const money = useMoneyInput({ value, onChange: (v) => onChange(v ?? Math.max(0, min)), min, max: max ?? Infinity, step });
  return (
    <div className="tf">
      <label htmlFor={id}>{label}</label>
      <div className="tf-box">
        <span aria-hidden>R$</span>
        <input id={id} {...money} aria-describedby={help ? `${id}-h` : undefined} />
        {suffix && <span aria-hidden>{suffix}</span>}
      </div>
      {help && <small id={`${id}-h`} className="dim">{help}</small>}
    </div>
  );
}

export function Field(props: {
  label: string; value: number; onChange: (v: number) => void; suffix?: string; prefix?: string;
  step?: number; min?: number; max?: number; help?: string; decimals?: number;
}) {
  return props.prefix === "R$" ? <MoneyField {...props} /> : <PlainField {...props} />;
}

function PlainField({ label, value, onChange, suffix, prefix, step = 1, min = 0, max, help, decimals }: {
  label: string; value: number; onChange: (v: number) => void; suffix?: string; prefix?: string;
  step?: number; min?: number; max?: number; help?: string; decimals?: number;
}) {
  const id = useId();
  const [text, setText] = useState(String(value).replace(".", ","));
  // Mantém o texto em sincronia quando o valor muda por fora (ex.: preset)
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) { setText(decimals !== undefined ? value.toFixed(decimals).replace(".", ",") : String(value).replace(".", ",")); last.current = value; }
  }, [value, decimals]);
  return (
    <div className="tf">
      <label htmlFor={id}>{label}</label>
      <div className="tf-box">
        {prefix && <span aria-hidden>{prefix}</span>}
        <input id={id} inputMode="decimal" value={text} aria-describedby={help ? `${id}-h` : undefined}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^\d,.-]/g, "");
            setText(raw);
            const n = parseBR(raw);
            if (raw.trim() !== "" && Number.isFinite(n)) {
              const v = Math.min(max ?? Infinity, Math.max(min, n));
              last.current = v; onChange(v);
            }
          }}
          onBlur={() => setText(String(+last.current.toFixed(6)).replace(".", ","))}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            const v = Math.min(max ?? Infinity, Math.max(min, +(last.current + (e.key === "ArrowUp" ? step : -step)).toFixed(6)));
            last.current = v; setText(String(v).replace(".", ",")); onChange(v);
          }} />
        {suffix && <span aria-hidden>{suffix}</span>}
      </div>
      {help && <small id={`${id}-h`} className="dim">{help}</small>}
    </div>
  );
}

export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div className="tf">
      <span id={id} className="tf-label">{label}</span>
      <div className="choice-group" role="group" aria-labelledby={id}>
        {options.map(([v, l]) => <button key={v} type="button" className="choice" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
      </div>
    </div>
  );
}

// ───────────────────────── Saídas ─────────────────────────

export function Out({ label, children, hint, tone, big }: { label: string; children: ReactNode; hint?: ReactNode; tone?: "up" | "down" | ""; big?: boolean }) {
  return (
    <div className={`to${big ? " to-big" : ""}`}>
      <span className="to-l">{label}</span>
      <strong className={`to-v ${tone ?? ""}`}>{children}</strong>
      {hint && <small className="dim">{hint}</small>}
    </div>
  );
}

export function Verdict({ children, tone = "info" }: { children: ReactNode; tone?: "good" | "warn" | "info" }) {
  return <p className={`verdict verdict-${tone}`} role="status" aria-live="polite">{children}</p>;
}

export function Formula({ children }: { children: ReactNode }) {
  return <code className="formula">{children}</code>;
}

/** Cartão de ferramenta com cabeçalho, entradas, saídas e nota de rodapé. */
export function Tool({ id, title, tag, intro, children, foot }: { id: string; title: string; tag: string; intro: ReactNode; children: ReactNode; foot: ReactNode }) {
  const mode = useMode();
  return (
    <section id={id} className="wg card tool" aria-labelledby={`${id}-t`} data-mode={mode}>
      <header className="wg-head tool-head">
        <h3 id={`${id}-t`}>{title}</h3>
        <span className="tool-tag">{tag}</span>
        <a className="tool-how" href={`/metodologia#${id}`} title="Fórmula, premissas e fontes desta ferramenta">Como calculamos?</a>
      </header>
      <p className="muted tool-intro">{intro}</p>
      {children}
      <footer className="wg-src">{foot}</footer>
    </section>
  );
}

// ───────────────────────── Mini gráfico de linha ─────────────────────────

export function LineChart({ series, height = 150, label, fmtY, zero }: {
  series: Array<{ data: number[]; cls: string; name: string }>; height?: number; label: string; fmtY: (v: number) => string; zero?: boolean;
}) {
  const W = 560, H = height, P = { l: 84, r: 8, t: 10, b: 18 };
  const all = series.flatMap((s) => s.data).filter(Number.isFinite);
  if (!all.length) return null;
  let lo = Math.min(...all), hi = Math.max(...all);
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (hi === lo) hi = lo + 1;
  const n = Math.max(...series.map((s) => s.data.length)) - 1 || 1;
  const x = (i: number) => P.l + (i / n) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  return (
    <svg className="tool-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {[0, 0.5, 1].map((t) => {
        const v = lo + (hi - lo) * t;
        return <g key={t}><line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} className="pb-grid-l" /><text x={P.l - 6} y={y(v) + 4} textAnchor="end" className="pb-axis">{fmtY(v)}</text></g>;
      })}
      {series.map((s) => (
        <path key={s.name} className={`tc-line ${s.cls}`} pathLength={1}
          d={s.data.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")} />
      ))}
    </svg>
  );
}

// ───────────────────────── Formatação ─────────────────────────

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brl0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const R$ = (v: number) => (Number.isFinite(v) ? brl.format(v) : "—");
export const R$0 = (v: number) => (Number.isFinite(v) ? brl0.format(v) : "—");
export const pct = (v: number, d = 2) => (Number.isFinite(v) ? `${(v * 100).toFixed(d).replace(".", ",")}%` : "—");
export const num = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d).replace(".", ",") : "—");
export const months = (m: number) => {
  if (!Number.isFinite(m)) return "não chega com esses números";
  const y = Math.floor(m / 12), r = m % 12;
  return [y && `${y} ${y === 1 ? "ano" : "anos"}`, r && `${r} ${r === 1 ? "mês" : "meses"}`].filter(Boolean).join(" e ") || "já chegou";
};
