"use client";

import { useEffect, useRef, useState } from "react";
import { useMoneyInput } from "../useMoneyInput";

type Rate = { k: string; v: number; tone: "good" | "bad" | "flat" };

const YEAR_S = 365.25 * 24 * 3600;
const brl4 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 4, maximumFractionDigits: 4 });
const brl2 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Início do ano em Brasília (UTC-3, sem horário de verão). */
const yearStart = (now: Date) => Date.UTC(new Date(now.getTime() - 3 * 3600e3).getUTCFullYear(), 0, 1, 3);

const motionOff = () =>
  document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * "Seu dinheiro agora": quanto um valor teria rendido (ou perdido para a inflação) desde 1º de janeiro,
 * se as taxas de hoje valessem o ano todo. Os contadores andam em tempo real; ao entrar na tela,
 * sobem do zero até o valor (como um contador de cotação).
 */
export function LiveMoney({ rates, now }: { rates: Rate[]; now: number }) {
  const [amount, setAmount] = useState(10000);
  // Começa com a hora do servidor: o HTML já sai com os valores certos (leitores sem JavaScript não veem R$ 0,0000).
  const [t, setT] = useState<number>(() => (now - yearStart(new Date(now))) / 1000); // segundos desde 1º de janeiro
  const [intro, setIntro] = useState(1); // 0 → 1 na entrada
  const box = useRef<HTMLDivElement>(null);
  const money = useMoneyInput({ value: amount, onChange: (v) => setAmount(v ?? 0), min: 0, max: 1e9, step: 1000 });

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (ts: number) => {
      if (ts - last > 90) { last = ts; const d = new Date(); setT((d.getTime() - yearStart(d)) / 1000); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Contador sobe do zero só se o bloco ainda estiver fora da tela; se já estiver visível, fica no valor.
  useEffect(() => {
    const el = box.current;
    if (!el || motionOff()) return;
    let raf = 0;
    let first = true;
    const io = new IntersectionObserver(([e]) => {
      if (first) {
        first = false;
        if (e.isIntersecting) { io.disconnect(); return; }
        setIntro(0);
        return;
      }
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / 1400);
        setIntro(1 - Math.pow(1 - p, 3));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  const gain = (r: number, secs: number) => amount * (Math.pow(1 + r / 100, secs / YEAR_S) - 1);

  return (
    <div ref={box} className="lm">
      <label className="lm-in">
        <span className="dim">Se você tivesse</span>
        <span className="lm-field">
          R$
          <input {...money} aria-label="Valor aplicado em reais" />
        </span>
        <span className="dim">desde 1º de janeiro…</span>
      </label>
      <ul className="lm-rows">
        {rates.map((r) => {
          const v = gain(r.v, t) * intro;
          const perSec = gain(r.v, t + 1) - gain(r.v, t);
          return (
            <li key={r.k} className={`lm-${r.tone}`}>
              <span className="lm-k">{r.k}<small className="dim">{r.v.toFixed(2).replace(".", ",")}% a.a.</small></span>
              <strong className="lm-v mono" aria-live="off">{r.tone === "bad" ? "−" : "+"}{brl4.format(v)}</strong>
              <small className="dim mono">{r.tone === "bad" ? "−" : "+"}{brl2.format(perSec * 3600)} por hora</small>
            </li>
          );
        })}
      </ul>
      <p className="dim">Simulação bruta (antes do IR), supondo que as taxas de hoje valessem desde o início do ano. Não é garantia de rendimento.</p>
    </div>
  );
}
