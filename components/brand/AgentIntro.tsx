"use client";

import { useEffect, useRef, useState } from "react";
import { FinAgentLogo, type FinAgentLogoHandle } from "./FinAgentLogo";

/**
 * Abertura do FinAgent, com cara de inteligência artificial:
 * 1. uma rede neural se acende ao fundo e os sinais convergem para o centro (inferência);
 * 2. o núcleo do FinAgent nasce da rede e faz uma "consulta";
 * 3. o nome se decodifica de caracteres aleatórios e um log de inicialização é escrito token a token;
 * 4. a saída abre como uma íris a partir do núcleo, revelando o chat.
 * Não bloqueia: um clique pula, e com movimento reduzido ela não aparece.
 * `short` toca uma versão rápida (para quem já viu a abertura nesta sessão).
 */
const LOG_FULL = ["carregando modelo FinAgent", "conectando Banco Central · B3 · Cripto", "contexto pronto [ok]"];
const LOG_SHORT = ["retomando contexto [ok]"];
const GLYPHS = "01<>/{}[]#$%&*+=?ΣΔλ";

/** Texto que se "decodifica": cada letra passa por caracteres aleatórios até assentar. */
function Decode({ text, start, dur }: { text: string; start: number; dur: number }) {
  const [out, setOut] = useState(() => text.replace(/\S/g, " "));
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now() + start;
    const tick = (now: number) => {
      const t = (now - t0) / dur;
      if (t >= 1) { setOut(text); return; }
      setOut(
        [...text].map((ch, i) => {
          if (ch === " ") return " ";
          const settle = i / text.length;
          if (t > settle) return ch;
          return t > settle - 0.35 ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)] : " ";
        }).join(""),
      );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, start, dur]);
  return <>{out}</>;
}

/** Log de inicialização escrito em "tokens" (pedaços de 1 a 3 caracteres), como a saída de um modelo. */
function TokenLog({ lines, start, perLine }: { lines: string[]; start: number; perLine: number }) {
  const [shown, setShown] = useState<string[]>([]);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    lines.forEach((line, li) => {
      const tokens = line.match(/.{1,3}/gu) ?? [line];
      tokens.forEach((_, ti) => {
        timers.push(setTimeout(() => {
          setShown((s) => {
            const next = [...s];
            next[li] = tokens.slice(0, ti + 1).join("");
            return next;
          });
        }, start + li * perLine + (ti * (perLine * 0.8)) / tokens.length));
      });
    });
    return () => timers.forEach(clearTimeout);
  }, [lines, start, perLine]);
  return (
    <ol className="ai-log">
      {lines.map((l, i) => shown[i] !== undefined && (
        <li key={l} className={shown[i] === l ? "is-done" : ""}>
          <span className="ai-log-p">›</span> {shown[i]}
          {shown[i] !== l && <span className="ai-caret" />}
        </li>
      ))}
    </ol>
  );
}

/** Rede neural de fundo: neurônios ligados aos vizinhos e sinais correndo em direção ao centro. */
function NeuralField({ total, phase }: { total: number; phase: "in" | "out" | "done" }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = canvas.clientWidth || 400, H = canvas.clientHeight || 520;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const cx = W / 2, cy = H * 0.42;
    const rand = (i: number) => Math.abs((Math.sin(i * 91.17 + 7.3) * 43758.5453) % 1);
    // Neurônios em anéis ao redor do centro (o núcleo fica livre)
    const nodes = Array.from({ length: 46 }, (_, i) => {
      const ring = 1 + (i % 4);
      const a = rand(i) * Math.PI * 2;
      const r = Math.min(W, H) * (0.16 + ring * 0.1) * (0.85 + rand(i + 50) * 0.3);
      return { x: cx + Math.cos(a) * r * 1.15, y: cy + Math.sin(a) * r, ring, born: 0.05 + rand(i + 9) * 0.3 };
    });
    // Cada neurônio se liga aos 2 vizinhos mais próximos e ao vizinho mais próximo do anel de dentro
    const edges: Array<[number, number]> = [];
    nodes.forEach((n, i) => {
      const near = nodes.map((m, j) => ({ j, d: Math.hypot(m.x - n.x, m.y - n.y) })).filter((o) => o.j !== i).sort((a, b) => a.d - b.d);
      near.slice(0, 2).forEach((o) => edges.push([i, o.j]));
      const inner = near.find((o) => nodes[o.j].ring < n.ring);
      if (inner) edges.push([i, inner.j]);
    });
    // Sinais: viajam de fora para dentro, pelas sinapses e depois direto ao núcleo
    const pulses = Array.from({ length: 26 }, (_, i) => ({ from: Math.floor(rand(i + 300) * nodes.length), t0: rand(i + 200) * 0.6, speed: 0.9 + rand(i + 400) * 0.8 }));

    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const t = (now - t0) / total; // 0 → 1 ao longo da abertura
      const out = phaseRef.current === "out";
      const collapse = out ? clamp01((t - 0.86) / 0.14) : 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const P = (n: { x: number; y: number }) => ({ x: lerp(n.x, cx, collapse * collapse), y: lerp(n.y, cy, collapse * collapse) });

      edges.forEach(([a, b], k) => {
        const g = clamp01((t - 0.08 - (k % 9) * 0.02) / 0.25);
        if (g <= 0) return;
        const A = P(nodes[a]), B = P(nodes[b]);
        ctx.strokeStyle = `rgba(59,130,246,${0.28 * g})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(lerp(A.x, B.x, g), lerp(A.y, B.y, g)); ctx.stroke();
      });
      nodes.forEach((n) => {
        const g = clamp01((t - n.born) / 0.15);
        if (g <= 0) return;
        const q = P(n);
        ctx.fillStyle = `rgba(125,249,255,${0.8 * g})`;
        ctx.beginPath(); ctx.arc(q.x, q.y, 1.8 + (4 - n.ring) * 0.5, 0, Math.PI * 2); ctx.fill();
      });
      pulses.forEach((p) => {
        const f = ((t - p.t0) * p.speed * 2.2) % 1;
        if (t < p.t0 || f < 0) return;
        const A = P(nodes[p.from]);
        const x = lerp(A.x, cx, f * f), y = lerp(A.y, cy, f * f);
        const tail = 18 * (1 - f);
        const dx = cx - A.x, dy = cy - A.y, len = Math.hypot(dx, dy) || 1;
        const grad = ctx.createLinearGradient(x - (dx / len) * tail, y - (dy / len) * tail, x, y);
        grad.addColorStop(0, "rgba(34,211,238,0)"); grad.addColorStop(1, "rgba(165,243,252,0.9)");
        ctx.strokeStyle = grad; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - (dx / len) * tail, y - (dy / len) * tail); ctx.lineTo(x, y); ctx.stroke();
      });
      // Clarão de inferência quando a rede converge
      if (collapse > 0) {
        const r = 30 + collapse * Math.max(W, H);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, `rgba(56,189,248,${0.35 * (1 - collapse)})`); g.addColorStop(1, "rgba(103,232,249,0)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [total]);
  return <canvas ref={ref} className="ai-field" aria-hidden />;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function AgentIntro({ size = 120, short = false, onDone }: { size?: number; short?: boolean; onDone?: () => void }) {
  const [phase, setPhase] = useState<"in" | "out" | "done">("in");
  const core = useRef<FinAgentLogoHandle>(null);
  const total = short ? 1100 : 2900;

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
    if (calm) { setPhase("done"); onDone?.(); return; }
    if (short) core.current?.analyze(); else core.current?.assemble(true);
    const t1 = setTimeout(() => setPhase("out"), total - 420);
    const t2 = setTimeout(() => { setPhase("done"); onDone?.(); }, total);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "done") return null;
  return (
    <div className={`agent-intro ai-intro${short ? " is-short" : ""}`} data-phase={phase} aria-hidden="true"
      onClick={() => { setPhase("done"); onDone?.(); }}>
      <NeuralField total={total} phase={phase} />
      <FinAgentLogo ref={core} size={size} assemblyDuration={1.1} analyzeDuration={short ? 0.9 : 1.2} />
      <div className="agent-intro-title"><Decode text="FinAgent AI" start={short ? 0 : 250} dur={short ? 380 : 700} /></div>
      <TokenLog lines={short ? LOG_SHORT : LOG_FULL} start={short ? 150 : 700} perLine={short ? 500 : 520} />
    </div>
  );
}
