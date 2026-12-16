"use client";

import { useEffect, useState } from "react";
import { useMoneyInput } from "../useMoneyInput";

type Rate = { k: string; v: number; tone: "good" | "bad" | "flat" };

const YEAR_S = 365.25 * 24 * 3600;
const brl4 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 4, maximumFractionDigits: 4 });
const brl2 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Início do ano em Brasília (UTC-3, sem horário de verão). */
const yearStart = (now: Date) => Date.UTC(new Date(now.getTime() - 3 * 3600e3).getUTCFullYear(), 0, 1, 3);

/**
 * "Seu dinheiro agora": quanto um valor teria rendido (ou perdido para a inflação) desde 1º de janeiro,
 * se as taxas de hoje valessem o ano todo. Os contadores andam em tempo real e
 * mostram o valor desde o primeiro quadro (sem subir do zero, que deixava R$ 0,0000 fora da tela).
 */
export function LiveMoney({ rates, now }: { rates: Rate[]; now: number }) {
  const [amount, setAmount] = useState(10000);
  // Começa com a hora do servidor: o HTML já sai com os valores certos (leitores sem JavaScript não veem R$ 0,0000).
  const [t, setT] = useState<number>(() => (now - yearStart(new Date(now))) / 1000); // segundos desde 1º de janeiro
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

  const gain = (r: number, secs: number) => amount * (Math.pow(1 + r / 100, secs / YEAR_S) - 1);

  return (
    <div className="lm">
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
          const v = gain(r.v, t);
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
