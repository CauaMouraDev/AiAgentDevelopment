"use client";

import { useEffect, useRef, useState } from "react";
import type { Ind, LiveSnapshot } from "@/lib/live-types";
import { useAgo, useLive } from "@/components/brand/useLive";

export type TermData = LiveSnapshot["term"];

type Line = { id: number; kind: "cmd" | "out" | "ok" | "err" | "dim"; text: string };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brl4 = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 4, maximumFractionDigits: 4 });
const pct = (v: number) => `${v.toFixed(2).replace(".", ",")}%`;
const num = (s: string | undefined) => (s == null ? NaN : Number(s.replace(/\./g, "").replace(",", ".").replace(/[^\d.-]/g, "")));
const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

const HELP = [
  "comandos disponíveis:",
  "  taxas                    Selic, CDI, IPCA e poupança de hoje",
  "  selic | cdi | ipca | poupanca | dolar | ibov",
  "  cripto                   BTC, ETH e SOL agora (R$)",
  "  tesouro                  taxas do Tesouro Direto agora",
  "  status                   fontes e horário de cada dado",
  "  leituras                 juro real, spreads e inflação implícita",
  "  juros 10000 12 5         R$ 10 mil a 12% a.a. por 5 anos",
  "  real 12                  quanto 12% a.a. rende acima do IPCA",
  "  meta 1000000 2000        meses até a meta com aporte mensal (taxa: CDI)",
  "  limpar                   limpa a tela",
];

function run(input: string, d: TermData): Array<Omit<Line, "id">> {
  const [cmd, ...args] = input.trim().toLowerCase().split(/\s+/);
  const ind = (label: string, x: Ind, unit = "a.a.") =>
    x ? [{ kind: "ok" as const, text: `${label.padEnd(10)} ${unit === "R$" ? brl4(x.v) : pct(x.v) + " " + unit}` }, { kind: "dim" as const, text: `           referência ${x.ref}` }]
      : [{ kind: "err" as const, text: `${label}: dado indisponível agora` }];
  switch (cmd) {
    case "": return [];
    case "ajuda": case "help": case "?": return HELP.map((t) => ({ kind: "out", text: t }));
    case "selic": return ind("Selic", d.selic);
    case "cdi": return ind("CDI", d.cdi);
    case "ipca": return ind("IPCA 12m", d.ipca, "em 12 meses");
    case "poupanca": case "poupança": return ind("Poupança", d.poupanca, "a.a. (rendimento do mês, anualizado)");
    case "dolar": case "dólar": case "usd": return ind("Dólar", d.dolar, "R$");
    case "ibov": case "ibovespa": return d.ibov
      ? [{ kind: "ok", text: `Ibovespa  ${d.ibov.v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} pts` }, { kind: "dim", text: `          ${d.ibov.ref}` }]
      : [{ kind: "err", text: "Ibovespa: dado indisponível agora" }];
    case "status": return [
      { kind: "out", text: "fonte                     dado                        atualização" },
      { kind: "dim", text: "Banco Central (SGS/PTAX)  Selic, CDI, IPCA, poupança  quando o BCB publica" },
      { kind: "dim", text: "Yahoo Finance             dólar e euro à vista        a cada minuto" },
      { kind: "dim", text: "B3 via Yahoo Finance      Ibovespa e ações            atraso de 15 min (regra da B3)" },
      { kind: "dim", text: "CoinGecko                 BTC, ETH, SOL               a cada minuto" },
      { kind: "dim", text: "Tesouro Direto            taxas dos títulos           vitrine oficial, ao longo do dia" },
      { kind: "ok", text: "este terminal sincroniza com as fontes a cada 15 s" },
    ];
    case "taxas": return [...ind("Selic", d.selic), ...ind("CDI", d.cdi), ...ind("IPCA 12m", d.ipca, "em 12 meses"), ...ind("Poupança", d.poupanca, "a.a. (mês anualizado)")].filter((l) => l.kind !== "dim");
    case "cripto": case "btc": case "eth": case "sol": {
      const list = cmd === "cripto" ? d.cripto : d.cripto.filter((c) => c.sym.toLowerCase() === cmd);
      if (!list.length) return [{ kind: "err", text: "cotações de cripto indisponíveis agora" }];
      return list.map((c) => ({ kind: (c.chg ?? 0) >= 0 ? "ok" : "err", text: `${c.sym.padEnd(5)} ${brl(c.price).padStart(16)}   ${c.chg == null ? "—" : (c.chg > 0 ? "▲ " : "▼ ") + pct(Math.abs(c.chg))} 24h` }));
    }
    case "tesouro":
      return d.tesouro.length ? d.tesouro.map((t) => ({ kind: t.live ? "ok" as const : "dim" as const, text: `${t.name.padEnd(24)} ${t.label}${t.live ? "" : "  (último fechamento)"}` })) : [{ kind: "err", text: "Tesouro indisponível agora" }];
    case "leituras": case "spread": {
      const out: Array<Omit<Line, "id">> = [{ kind: "out", text: "leitura                    valor        cálculo" }];
      const row = (k: string, v: string, f: string, ok = true) => out.push({ kind: ok ? "ok" : "err", text: `${k.padEnd(26)} ${v.padEnd(12)} ${f}` });
      const rate = (t?: { label: string }) => { const m = t?.label.match(/(\d+,\d+)%/); return m ? Number(m[1].replace(",", ".")) : NaN; };
      if (d.selic && d.ipca) { const r = ((1 + d.selic.v / 100) / (1 + d.ipca.v / 100) - 1) * 100; row("juro real ex-post", pct(r), "(1+Selic)/(1+IPCA 12m)−1", r >= 0); }
      if (d.cdi && d.selic) row("spread CDI − Selic", `${Math.round((d.cdi.v - d.selic.v) * 100)} bps`, "CDI over − Selic meta");
      if (d.poupanca && d.cdi) row("poupança / CDI", `${((d.poupanca.v / d.cdi.v) * 100).toFixed(1).replace(".", ",")}%`, "rendimento anualizado ÷ CDI");
      const pre = d.tesouro.find((t) => /Prefixado/i.test(t.name)), ip = d.tesouro.find((t) => /IPCA/i.test(t.name));
      const [rp, ri] = [rate(pre), rate(ip)];
      if (Number.isFinite(rp) && Number.isFinite(ri)) {
        const be = ((1 + rp / 100) / (1 + ri / 100) - 1) * 100;
        row("inflação implícita", pct(be), "(1+pré)/(1+IPCA+ real)−1");
        const yr = (n: string) => n.match(/\d{4}/)?.[0];
        out.push({ kind: "dim", text: `  ${pre!.name} × ${ip!.name}: ${yr(pre!.name) === yr(ip!.name) ? "mesmo vencimento" : "vencimentos diferentes, leitura aproximada"}` });
        if (d.ipca) out.push({ kind: "dim", text: `  ${be > d.ipca.v ? "mercado precifica inflação acima" : "mercado precifica inflação abaixo"} do IPCA 12m (${pct(d.ipca.v)})` });
      }
      if (out.length === 1) return [{ kind: "err", text: "leituras indisponíveis agora" }];
      out.push({ kind: "dim", text: "  fontes: BCB (SGS) e Tesouro Direto · não é recomendação" });
      return out;
    }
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

const brlc = (v: number) => v >= 1e6 ? `R$ ${(v / 1e6).toFixed(2).replace(".", ",")} mi` : v >= 1e3 ? `R$ ${(v / 1e3).toFixed(1).replace(".", ",")} mil` : brl(v);
const chgText = (c: number | null | undefined) => (c == null ? null : `${c >= 0 ? "▲" : "▼"} ${pct(Math.abs(c))}`);

type Deck = { cmd: string; label?: string; title: string; value: string; chg?: number | null; live?: boolean };
function deckOf(d: TermData, snap: LiveSnapshot): Deck[] {
  const tape = (k: string) => snap.tape.find((t) => t.k === k);
  const btc = d.cripto.find((c) => c.sym === "BTC");
  const tIpca = d.tesouro.find((t) => /IPCA/.test(t.name));
  return [
    { cmd: "taxas", title: "Juros e inflação", value: d.selic ? `Selic ${pct(d.selic.v)}` : "Selic, CDI, IPCA" },
    { cmd: "dolar", title: "Dólar à vista", value: d.dolar ? brl4(d.dolar.v) : "indisponível", chg: tape("USDBRL")?.chg, live: true },
    { cmd: "ibov", title: "Ibovespa", value: d.ibov ? `${d.ibov.v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} pts` : "indisponível", chg: tape("IBOV")?.chg, live: true },
    { cmd: "cripto", title: "Cripto em R$", value: btc ? `BTC ${brlc(btc.price)}` : "BTC, ETH, SOL", chg: btc?.chg, live: true },
    { cmd: "tesouro", title: "Tesouro Direto", value: tIpca ? `${tIpca.label.replace("IPCA + ", "IPCA+ ")}` : "taxas de agora", live: !!tIpca?.live },
    { cmd: "leituras", title: "Juro real e spreads", value: d.selic && d.ipca ? `real ${pct(((1 + d.selic.v / 100) / (1 + d.ipca.v / 100) - 1) * 100)}` : "leituras derivadas" },
    { cmd: "juros 10000 12 5", label: "juros", title: "Juros compostos", value: "10 mil · 12% · 5 anos" },
    { cmd: "meta 1000000 2000", label: "meta", title: "Meta no CDI", value: "1 mi · 2 mil/mês" },
  ];
}

/** Terminal de comandos: respostas com dados reais, digitadas na tela como num console. */
export function Terminal({ initial }: { initial: LiveSnapshot }) {
  const { snap, syncedAt, status, moves, rev } = useLive(initial);
  const data = snap.term;
  const ago = useAgo(syncedAt);
  const deck = deckOf(data, snap);
  const [lines, setLines] = useState<Line[]>([{ id: 0, kind: "dim", text: 'FinAgent terminal v2 · dados sincronizados com as fontes · digite "ajuda" ou escolha um comando abaixo' }]);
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
      <div className="term-bar">
        <span aria-hidden className="term-dots"><i /><i /><i /></span>
        <span className="term-path" aria-hidden>finagent@monixing: ~</span>
        <span className={`term-sync is-${status}`} role="status" aria-live="off">
          <i aria-hidden />
          {status === "error" ? "reconectando" : status === "sync" ? "sincronizando" : "ao vivo"}
          {ago != null && status !== "sync" && <b>{ago < 2 ? "agora" : `há ${ago}s`}</b>}
        </span>
      </div>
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
      <div className="term-deck" role="group" aria-label="Comandos rápidos">
        {deck.map((c, i) => {
          const key = c.cmd === "dolar" ? "USDBRL" : c.cmd === "ibov" ? "IBOV" : c.cmd === "cripto" ? "BTC" : "";
          const mv = key ? moves[key] : undefined;
          return (
            <button key={c.cmd} type="button" className={`td-card${c.live ? " is-live" : ""}`} onClick={(e) => { e.stopPropagation(); if (!typing) exec(c.cmd); }}
              aria-label={`Executar ${c.cmd}: ${c.title}, ${c.value}`}>
              <span className="td-top">
                <span className="td-n" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                <span className="td-cmd" title={c.cmd}><b aria-hidden>›</b> {c.label ?? c.cmd}</span>
                {c.live && <i className="td-dot" aria-hidden />}
              </span>
              <span className="td-title">{c.title}</span>
              <span className="td-val">
                <span key={mv ? `${c.cmd}-${rev}` : c.cmd} className={mv ? (mv > 0 ? "flash-up" : "flash-down") : undefined}>{c.value}</span>
                {chgText(c.chg) && <em className={(c.chg ?? 0) >= 0 ? "up" : "down"}>{chgText(c.chg)}</em>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
