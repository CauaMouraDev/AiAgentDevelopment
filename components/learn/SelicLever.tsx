"use client";

import { useState } from "react";
import { FALLBACK_RATES } from "@/lib/finance";

const p2 = (v: number) => v.toFixed(2).replace(".", ",");
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const MIN = 2, MAX = 20, RULE = 8.5;

/**
 * Alavanca da Selic: arraste a taxa e veja o que acontece com o CDI, a poupança e o juro real.
 * Mostra a regra da poupança (acima de 8,5%: 0,5% ao mês; abaixo: 70% da Selic).
 */
export function SelicLever({ selic, ipca }: { selic: number | null; ipca: number | null }) {
  const [s, setS] = useState(selic ?? FALLBACK_RATES.selic);
  const cdi = Math.max(0, s - 0.1);
  const high = s > RULE;
  const poup = high ? (Math.pow(1.005, 12) - 1) * 100 : s * 0.7;
  const real = ipca != null ? ((1 + cdi / 100) / (1 + ipca / 100) - 1) * 100 : null;
  const pos = (v: number) => `${((v - MIN) / (MAX - MIN)) * 100}%`;
  const bars = [
    { k: "Selic", v: s, c: "var(--accent-2)" },
    { k: "CDI", v: cdi, c: "var(--accent)" },
    { k: "Poupança (sem TR)", v: poup, c: "#f2b84b" },
    ...(real != null ? [{ k: "Juro real do CDI", v: real, c: real >= 0 ? "var(--good)" : "var(--bad)" }] : []),
  ];
  // CDB 100% do CDI por 1 ano (IR 17,5%) contra a poupança, R$ 10 mil
  const cdbNet = 10000 * (cdi / 100) * (1 - 0.175);
  const poupNet = 10000 * (poup / 100);
  const mood = s >= 13 ? "Juros altos: crédito caro, renda fixa rende muito." : s >= 8 ? "Juros moderados." : "Juros baixos: crédito barato, renda fixa rende pouco e a bolsa costuma atrair mais gente.";

  return (
    <div className="lever">
      <div className="lever-top">
        <span className="dim">Selic</span>
        <strong className="lever-big mono">{p2(s)}%</strong>
        {selic != null && <button type="button" className="goal-link" onClick={() => setS(selic)}>voltar para a Selic de hoje ({p2(selic)}%)</button>}
      </div>
      <div className="lever-track">
        {selic != null && <span className="lever-today" style={{ left: pos(selic) }} aria-hidden>▼ hoje</span>}
        <input type="range" min={MIN} max={MAX} step={0.25} value={s} onChange={(e) => setS(+e.target.value)} aria-label="Taxa Selic simulada, % ao ano" />
        <div className="lever-zones" aria-hidden>
          <span style={{ width: pos(RULE) }}>poupança = 70% da Selic</span>
          <span>poupança = 0,5% ao mês</span>
        </div>
      </div>

      <ul className="lever-bars">
        {bars.map((b) => (
          <li key={b.k}>
            <span>{b.k}</span>
            <span className="lever-bar"><i style={{ width: `${Math.min(100, (Math.max(0, b.v) / MAX) * 100)}%`, background: b.c }} /></span>
            <strong className="mono">{p2(b.v)}%</strong>
          </li>
        ))}
      </ul>

      <div className={`lever-rulebox ${high ? "is-high" : "is-low"}`}>
        <strong>Regra da poupança agora:</strong> {high ? "Selic acima de 8,5%: poupança rende 0,5% ao mês (+TR), cerca de 6,17% ao ano." : "Selic até 8,5%: poupança rende 70% da Selic (+TR)."}
      </div>
      <p className="lever-cmp">
        R$ 10 mil por 1 ano: CDB 100% do CDI <b>{brl(cdbNet)}</b> líquido (IR 17,5%) contra <b>{brl(poupNet)}</b> na poupança.
        <span className="dim"> {mood}</span>
      </p>
      <p className="dim">Simulação educativa com taxas constantes e TR zero; não é previsão. O rendimento real da poupança soma a TR (Taxa Referencial, calculada pelo Banco Central) a essa regra: com a TR positiva, ele fica acima dos 6,17% ao ano, como no bloco “Seu dinheiro agora”.</p>
    </div>
  );
}
