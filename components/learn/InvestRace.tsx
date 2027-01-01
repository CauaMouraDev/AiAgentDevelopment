"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cdiPctAnnual, irRate } from "@/lib/finance";
import { motionOff, useInView } from "./useInView";
import { IR5 } from "@/lib/ir-isentos";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const p2 = (v: number) => v.toFixed(2).replace(".", ",");
const TERMS = [6, 12, 24, 36, 60];

type Lane = { id: string; name: string; note: string; annual: number; taxed: boolean; fixed?: number; color: string };

/**
 * Corrida dos investimentos: R$ X aplicados ao mesmo tempo em CDB, LCI, poupança e Tesouro IPCA+.
 * As barras correm mês a mês até o prazo e chegam no valor LÍQUIDO (com IR quando há),
 * mostrando na prática quando a isenção da LCI compensa a taxa menor, e o efeito do IR de 5% nas emitidas ou integralizadas a partir de 2027.
 */
export function InvestRace({ cdi, ipca, poup, ipcaPlus }: { cdi: number; ipca: number; poup: number | null; ipcaPlus: { name: string; rate: number } | null }) {
  const [amount, setAmount] = useState(10000);
  const [months, setMonths] = useState(24);
  const [cdbPct, setCdbPct] = useState(110);
  const [lciPct, setLciPct] = useState(90);
  const [t, setT] = useState(0); // 0 → 1 progresso da corrida
  const [ref, seen] = useInView<HTMLDivElement>();
  const raf = useRef(0);

  const lanes: Lane[] = useMemo(() => [
    { id: "cdb", name: `CDB ${cdbPct}% do CDI`, note: "IR regressivo", annual: cdiPctAnnual(cdi, cdbPct / 100), taxed: true, color: "var(--accent)" },
    { id: "lci", name: `LCI/LCA ${lciPct}% do CDI`, note: "emitida e integralizada até 31/12/2026 · isenta de IR", annual: cdiPctAnnual(cdi, lciPct / 100), taxed: false, color: "var(--good)" },
    { id: "lci27", name: `LCI/LCA ${lciPct}% do CDI · emitida em 2027`, note: "IR de 5% (Lei 15.588/2026)", annual: cdiPctAnnual(cdi, lciPct / 100), taxed: false, fixed: IR5, color: "#5eead4" },
    ...(ipcaPlus ? [{ id: "ipca", name: `${ipcaPlus.name} · IPCA + ${p2(ipcaPlus.rate)}%`, note: `IPCA de ${p2(ipca)}% constante · IR`, annual: ((1 + ipcaPlus.rate / 100) * (1 + ipca / 100) - 1) * 100, taxed: true, color: "#a78bfa" }] : []),
    ...(poup != null ? [{ id: "poup", name: "Poupança", note: "isenta de IR", annual: poup, taxed: false, color: "#f2b84b" }] : []),
  ], [cdi, ipca, poup, ipcaPlus, cdbPct, lciPct]);

  const res = useMemo(() => {
    const ir = irRate(Math.round((months * 365) / 12));
    return lanes.map((l) => {
      const gross = amount * Math.pow(1 + l.annual / 100, months / 12);
      const rate = l.taxed ? ir : l.fixed ?? 0;
      const tax = (gross - amount) * rate;
      return { ...l, gross, tax, net: gross - tax, ir: rate };
    });
  }, [lanes, amount, months]);

  const ranked = [...res].sort((a, b) => b.net - a.net);
  const max = ranked[0]?.net ?? amount;
  const min = amount;

  function start() {
    cancelAnimationFrame(raf.current);
    if (motionOff()) { setT(1); return; }
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 2200);
      setT(p);
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    setT(0);
    raf.current = requestAnimationFrame(step);
  }
  useEffect(() => { if (seen) start(); return () => cancelAnimationFrame(raf.current); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [seen, amount, months, cdbPct, lciPct]);

  // Valor de cada pista no instante t da corrida (juros compostos mês a mês; IR só na chegada)
  const at = (r: (typeof res)[number]) => {
    const m = months * t;
    const g = amount * Math.pow(1 + r.annual / 100, m / 12);
    return t >= 1 ? r.net : g;
  };
  const cdb = res.find((r) => r.id === "cdb");
  const lci = res.find((r) => r.id === "lci");
  const equiv = lci && cdb ? lciPct / (1 - cdb.ir) : null;
  const equiv27 = lci && cdb ? (lciPct * (1 - IR5)) / (1 - cdb.ir) : null;

  return (
    <div className="race" ref={ref}>
      <div className="race-ctrls">
        <label><span>Valor <b>{brl(amount)}</b></span><input type="range" min={1000} max={200000} step={1000} value={amount} onChange={(e) => setAmount(+e.target.value)} /></label>
        <div className="race-chips" role="group" aria-label="Prazo">
          {TERMS.map((m) => <button key={m} type="button" aria-pressed={m === months} className={m === months ? "on" : ""} onClick={() => setMonths(m)}>{m < 12 ? `${m} meses` : `${m / 12} ano${m > 12 ? "s" : ""}`}</button>)}
        </div>
        <div className="race-pcts">
          <label>CDB <select value={cdbPct} onChange={(e) => setCdbPct(+e.target.value)}>{[95, 100, 105, 110, 115, 120, 130].map((v) => <option key={v} value={v}>{v}% do CDI</option>)}</select></label>
          <label>LCI/LCA <select value={lciPct} onChange={(e) => setLciPct(+e.target.value)}>{[80, 85, 88, 90, 92, 95, 100].map((v) => <option key={v} value={v}>{v}% do CDI</option>)}</select></label>
        </div>
      </div>

      <ol className="race-lanes">
        {res.map((r) => {
          const v = at(r);
          const w = Math.max(0.02, (v - min) / (max - min || 1));
          const pos = ranked.indexOf(r) + 1;
          return (
            <li key={r.id} style={{ ["--c" as string]: r.color }}>
              <div className="race-head">
                <span><strong>{t >= 1 && <span className={`race-pos p${pos}`}>{pos}º</span>}{r.name}</strong><small className="dim">{r.note}</small></span>
                <span className="race-v mono">{brl(v)}</span>
              </div>
              <div className="race-track">
                <i style={{ transform: `scaleX(${w})` }} />
                <span className="race-runner" style={{ left: `calc(${w * 100}% - 9px)` }} aria-hidden />
              </div>
              {t >= 1 && <small className="dim race-foot">lucro {brl(r.net - amount)}{r.tax > 0 ? ` · IR ${Math.round(r.ir * 1000) / 10}% (−${brl(r.tax)})` : " · sem IR"}</small>}
            </li>
          );
        })}
      </ol>

      {t >= 1 && equiv != null && (
        <p className="race-why">
          <strong>Por quê?</strong> Em {months} meses o IR do CDB é {(Math.round(cdb!.ir * 1000) / 10).toLocaleString("pt-BR")}%. Então uma LCI de {lciPct}% do CDI equivale a um CDB de
          <b> {(Math.round(equiv * 10) / 10).toLocaleString("pt-BR")}% do CDI</b>. {cdbPct > equiv ? "O CDB paga mais que isso e vence." : cdbPct < equiv ? "O CDB paga menos que isso e a LCI vence." : "Empate técnico."}
          {equiv27 != null && <> Emitida a partir de 2027, a mesma LCI paga 5% de IR e passa a equivaler a um CDB de <b>{(Math.round(equiv27 * 10) / 10).toLocaleString("pt-BR")}% do CDI</b>.</>}
        </p>
      )}
      <div className="race-foot-row">
        <button type="button" className="btn btn-ghost btn-sm" onClick={start}>Largar de novo</button>
        <span className="dim">Valores líquidos na chegada. Taxas constantes; não é promessa de rentabilidade.</span>
      </div>
    </div>
  );
}
