"use client";

import { useEffect, useRef, useState } from "react";

type Ind = { v: number; ref: string } | null;
export type TermData = {
  selic: Ind; cdi: Ind; ipca: Ind; poupanca: Ind; dolar: Ind;
  cripto: Array<{ sym: string; name: string; price: number; chg: number | null }>;
  tesouro: Array<{ name: string; label: string }>;
};

type Line = { id: number; kind: "cmd" | "out" | "ok" | "err" | "dim"; text: string };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${v.toFixed(2).replace(".", ",")}%`;
const num = (s: string | undefined) => (s == null ? NaN : Number(s.replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, "")));
const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

const HELP = [
  "comandos disponíveis:",
  "  taxas                    Selic, CDI, IPCA e poupança de hoje",
  "  selic | cdi | ipca | poupanca | dolar",
  "  cripto                   BTC, ETH e SOL agora (R$)",
  "  tesouro                  maiores taxas do Tesouro Direto",
  "  juros 10000 12 5         R$ 10 mil a 12% a.a. por 5 anos",
  "  real 12                  quanto 12% a.a. rende acima do IPCA",
  "  meta 1000000 2000        meses até a meta com aporte mensal (taxa: CDI)",
  "  limpar                   limpa a tela",
];
const SUGGEST = ["taxas", "cripto", "tesouro", "juros 10000 12 5", "meta 1000000 2000", "real 14"];

function run(input: string, d: TermData): Array<Omit<Line, "id">> {
  const [cmd, ...args] = input.trim().toLowerCase().split(/\s+/);
  const ind = (label: string, x: Ind, unit = "a.a.") =>
    x ? [{ kind: "ok" as const, text: `${label.padEnd(10)} ${unit === "R$" ? brl(x.v) : pct(x.v) + " " + unit}` }, { kind: "dim" as const, text: `           referência ${x.ref}` }]
      : [{ kind: "err" as const, text: `${label}: dado indisponível agora` }];
  switch (cmd) {
    case "": return [];
    case "ajuda": case "help": case "?": return HELP.map((t) => ({ kind: "out", text: t }));
    case "selic": return ind("Selic", d.selic);
    case "cdi": return ind("CDI", d.cdi);
    case "ipca": return ind("IPCA 12m", d.ipca, "em 12 meses");
    case "poupanca": case "poupança": return ind("Poupança", d.poupanca, "a.a. (rendimento do mês, anualizado)");
    case "dolar": case "dólar": case "usd": return ind("Dólar", d.dolar, "R$");
    case "taxas": return [...ind("Selic", d.selic), ...ind("CDI", d.cdi), ...ind("IPCA 12m", d.ipca, "em 12 meses"), ...ind("Poupança", d.poupanca, "a.a. (mês anualizado)")].filter((l) => l.kind !== "dim");
    case "cripto": case "btc": case "eth": case "sol": {
      const list = cmd === "cripto" ? d.cripto : d.cripto.filter((c) => c.sym.toLowerCase() === cmd);
      if (!list.length) return [{ kind: "err", text: "cotações de cripto indisponíveis agora" }];
      return list.map((c) => ({ kind: (c.chg ?? 0) >= 0 ? "ok" : "err", text: `${c.sym.padEnd(5)} ${brl(c.price).padStart(16)}   ${c.chg == null ? "—" : (c.chg > 0 ? "▲ " : "▼ ") + pct(Math.abs(c.chg))} 24h` }));
    }
    case "tesouro":
      return d.tesouro.length ? d.tesouro.map((t) => ({ kind: "ok", text: `${t.name.padEnd(24)} ${t.label}` })) : [{ kind: "err", text: "Tesouro indisponível agora" }];
    case "juros": {
      const [v, r, y] = [num(args[0]), num(args[1]), num(args[2])];
      if (![v, r, y].every(Number.isFinite) || v <= 0 || y <= 0 || y > 100) return [{ kind: "err", text: "uso: juros <valor> <taxa % a.a.> <anos>   ex.: juros 10000 12 5" }];
      const fv = v * Math.pow(1 + r / 100, y);
      const out: Array<Omit<Line, "id">> = [{ kind: "out", text: `${brl(v)} a ${pct(r)} a.a. por ${y} ${y === 1 ? "ano" : "anos"}:` }, { kind: "ok", text: `  valor bruto   ${brl(fv)}` }, { kind: "ok", text: `  lucro bruto   ${brl(fv - v)}` }];
      if (d.ipca) out.push({ kind: "dim", text: `  em reais de hoje (IPCA ${pct(d.ipca.v)} constante): ${brl(fv / Math.pow(1 + d.ipca.v / 100, y))}` });
      out.push({ kind: "dim", text: "  antes do IR · taxa constante · não é promessa de rentabilidade" });
      return out;
    }
    case "real": {
      const r = num(args[0]);
      if (!Number.isFinite(r)) return [{ kind: "err", text: "uso: real <taxa % a.a.>   ex.: real 12" }];
      if (!d.ipca) return [{ kind: "err", text: "IPCA indisponível agora" }];
      const real = ((1 + r / 100) / (1 + d.ipca.v / 100) - 1) * 100;
      return [{ kind: real >= 0 ? "ok" : "err", text: `${pct(r)} a.a. − IPCA ${pct(d.ipca.v)} = ${pct(real)} a.a. de ganho real` }, { kind: "dim", text: "  fórmula de Fisher: (1 + taxa) / (1 + inflação) − 1" }];
    }
    case "meta": {
      const [goal, monthly] = [num(args[0]), num(args[1])];
      const rate = Number.isFinite(num(args[2])) ? num(args[2]) : d.cdi?.v;
      if (!Number.isFinite(goal) || !Number.isFinite(monthly) || goal <= 0 || monthly <= 0 || rate == null) return [{ kind: "err", text: "uso: meta <valor> <aporte mensal> [taxa % a.a.]   ex.: meta 1000000 2000" }];
      const i = Math.pow(1 + rate / 100, 1 / 12) - 1;
      let bal = 0, m = 0;
      while (bal < goal && m < 1200) { bal = bal * (1 + i) + monthly; m++; }
      if (bal < goal) return [{ kind: "err", text: "a meta passa de 100 anos com esse aporte" }];
      return [{ kind: "ok", text: `${brl(goal)} em ${[Math.floor(m / 12) && `${Math.floor(m / 12)} ${Math.floor(m / 12) === 1 ? "ano" : "anos"}`, m % 12 && `${m % 12} ${m % 12 === 1 ? "mês" : "meses"}`].filter(Boolean).join(" e ") || "menos de 1 mês"}` }, { kind: "out", text: `  aportando ${brl(monthly)}/mês a ${pct(rate)} a.a.; você coloca ${brl(monthly * m)}` }, { kind: "dim", text: "  bruto, antes do IR · taxa constante" }];
    }
    default:
      return [{ kind: "err", text: `comando não encontrado: ${cmd}. digite "ajuda"` }];
  }
}

/** Terminal de comandos: respostas com dados reais, digitadas na tela como num console. */
export function Terminal({ data }: { data: TermData }) {
  const [lines, setLines] = useState<Line[]>([{ id: 0, kind: "dim", text: 'FinAgent terminal v1 · digite "ajuda" ou toque num comando abaixo' }]);
  const [value, setValue] = useState("");
  const [typing, setTyping] = useState(false);
  const hist = useRef<string[]>([]);
  const hi = useRef(-1);
  const seq = useRef(1);
  const screen = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => { screen.current?.scrollTo({ top: screen.current.scrollHeight }); }, [lines]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Ao aparecer na tela pela primeira vez, digita um comando de exemplo
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      if (calm()) { exec("taxas", false); return; }
      const demo = "taxas";
      setTyping(true);
      [...demo].forEach((_, k) => timers.current.push(window.setTimeout(() => setValue(demo.slice(0, k + 1)), 400 + k * 90)));
      timers.current.push(window.setTimeout(() => { setValue(""); setTyping(false); exec(demo, false); }, 400 + demo.length * 90 + 250));
    }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function push(kind: Line["kind"], text: string) {
    const id = seq.current++;
    setLines((l) => [...l.slice(-80), { id, kind, text }]);
    return id;
  }

  function exec(cmd: string, record = true) {
    const c = cmd.trim();
    if (record && c) { hist.current.unshift(c); hi.current = -1; }
    if (/^(limpar|clear|cls)$/i.test(c)) { setLines([]); return; }
    push("cmd", c);
    const out = run(c, data);
    if (calm()) { out.forEach((o) => push(o.kind, o.text)); return; }
    // Cada linha aparece digitada, uma depois da outra
    let t = 60;
    out.forEach((o) => {
      timers.current.push(window.setTimeout(() => {
        const id = push(o.kind, "");
        const step = Math.max(1, Math.ceil(o.text.length / 18));
        for (let k = step; k < o.text.length + step; k += step) {
          timers.current.push(window.setTimeout(() => setLines((l) => l.map((x) => (x.id === id ? { ...x, text: o.text.slice(0, k) } : x))), (k / step) * 16));
        }
      }, t));
      t += 90;
    });
  }

  return (
    <div className="term" ref={box} onClick={() => input.current?.focus({ preventScroll: true })}>
      <div className="term-bar" aria-hidden><i /><i /><i /><span>finagent@monixing: ~</span></div>
      <div className="term-screen" ref={screen} role="log" aria-live="polite" aria-label="Saída do terminal">
        {lines.map((l) => (
          <div key={l.id} className={`term-l term-${l.kind}`}>{l.kind === "cmd" ? <><b>$</b> {l.text}</> : l.text || " "}</div>
        ))}
        <form className="term-in" onSubmit={(e) => { e.preventDefault(); if (typing) return; exec(value); setValue(""); }}>
          <b aria-hidden>$</b>
          <input
            ref={input} value={value} onChange={(e) => setValue(e.target.value)} readOnly={typing}
            aria-label="Comando do terminal" autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="send"
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" && hist.current.length) { e.preventDefault(); hi.current = Math.min(hist.current.length - 1, hi.current + 1); setValue(hist.current[hi.current]); }
              if (e.key === "ArrowDown") { e.preventDefault(); hi.current = Math.max(-1, hi.current - 1); setValue(hi.current < 0 ? "" : hist.current[hi.current]); }
            }}
          />
          <span className="term-caret" aria-hidden />
        </form>
      </div>
      <div className="term-chips">
        {SUGGEST.map((s) => <button key={s} type="button" onClick={(e) => { e.stopPropagation(); if (!typing) exec(s); }}>{s}</button>)}
      </div>
    </div>
  );
}
