"use client";

import { useEffect, useMemo, useState } from "react";
import { HANDOFF_KEY, PREFILL_KEY } from "@/components/chat/CalcCard";
import {
  bazin, breakevenInflation, capm, compareFixedIncome, gordon, graham, impliedGrowth, marginOfSafety, passiveIncome,
} from "@/lib/tools";
import { Field, Formula, Num, Out, R$, R$0, Seg, Tool, Verdict, months, num, pct, useMode } from "./kit";
import { IR5, ir5EmVigor } from "@/lib/ir-isentos";

type Rates = { cdi: number; ipca: number; selic: number };

// ───────────────────────── 1. Renda fixa: CDB x LCI/LCA ─────────────────────────

export function FixedIncomeTool({ cdi, ipca }: Rates) {
  const pro = useMode() === "pro";
  const [amount, setAmount] = useState(10000);
  const [days, setDays] = useState(365);
  const [cdbPct, setCdb] = useState(105);
  const [lciPct, setLci] = useState(90);
  const [cdiIn, setCdi] = useState(+(cdi * 100).toFixed(2));
  const [ipcaIn, setIpca] = useState(+(ipca * 100).toFixed(2));
  const [pre, setPre] = useState(13.5);
  const [real, setReal] = useState(7.5);
  const [emissao, setEmissao] = useState<"2026" | "2027">(() => (ir5EmVigor() ? "2027" : "2026"));
  const lciTax = emissao === "2027" ? IR5 : 0;
  const [fromChat, setFromChat] = useState<{ cenario: string; ref: string | null } | null>(null);
  // Conta aberta a partir do FinAgent: mesmos parâmetros e mesma referência de CDI (vêm pelo sessionStorage da aba)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(HANDOFF_KEY);
      if (!raw) return;
      sessionStorage.removeItem(HANDOFF_KEY);
      const h = JSON.parse(raw);
      if (h.tool !== "renda-fixa" || Date.now() - h.at > 10 * 60_000) return;
      setAmount(h.amount); setDays(h.days); setCdi(h.cdi);
      if (h.taxed) setCdb(h.pct); else { setLci(h.pct); setEmissao(h.lciTax > 0 ? "2027" : "2026"); }
      setFromChat({ cenario: h.cenario, ref: h.ref });
      document.getElementById("renda-fixa")?.scrollIntoView({ block: "start" });
    } catch { /* storage indisponível */ }
  }, []);
  function askAgent() {
    const q = `Quanto rende R$ ${amount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} em um CDB de ${num(cdbPct, 2)}% do CDI por ${days} dias, líquido de IR?`;
    try { sessionStorage.setItem(PREFILL_KEY, q); } catch { /* sem storage */ }
    window.location.href = "/agente";
  }
  const r = useMemo(() => compareFixedIncome({ amount, days, cdi: cdiIn / 100, cdbPct: cdbPct / 100, lciPct: lciPct / 100, ipca: ipcaIn / 100, lciTax }), [amount, days, cdbPct, lciPct, cdiIn, ipcaIn, lciTax]);
  const be = breakevenInflation(pre / 100, real / 100);

  return (
    <Tool id="renda-fixa" title="CDB × LCI/LCA" tag="Renda fixa"
      intro={pro ? "Rendimento líquido com IR regressivo e IOF, gross-up, taxa real e inflação implícita entre prefixado e IPCA+." : "Descubra se vale mais um CDB (paga IR) ou uma LCI/LCA (isenta até 2026, 5% de IR a partir de 2027) para o seu prazo."}
      foot={<>CDI {pct(cdiIn / 100)} (BCB) · IR {pct(r.ir, 1)} para {days} dias · LCI/LCA têm prazo mínimo de 6 meses (CMN 5.215/2025) e são isentas só para pessoa física; as emitidas ou integralizadas a partir de 1º/01/2027 pagam IR de 5% (Lei 15.588/2026)</>}>
      <div className="tool-grid">
        <Field label="Valor investido" prefix="R$" value={amount} onChange={setAmount} step={1000} />
        <Field label="Prazo" suffix="dias" value={days} onChange={(v) => setDays(Math.max(1, Math.round(v)))} step={30} min={1} max={3650} />
        <Field label="CDB paga" suffix="% do CDI" value={cdbPct} onChange={setCdb} step={1} />
        <Field label="LCI/LCA paga" suffix="% do CDI" value={lciPct} onChange={setLci} step={1} />
        <Seg label="Emissão da LCI/LCA" value={emissao} onChange={setEmissao} options={[["2026", "Até 31/12/2026 (isenta)"], ["2027", "A partir de 2027 (IR de 5%)"]]} />
        {pro && <>
          <Field label="CDI ao ano" suffix="%" value={cdiIn} onChange={setCdi} step={0.25} />
          <Field label="IPCA projetado" suffix="% a.a." value={ipcaIn} onChange={setIpca} step={0.25} />
        </>}
      </div>
      <div className="tool-out">
        <Out label="CDB · ganho líquido" big tone={r.winner === "CDB" ? "up" : ""} hint={`saldo líquido ${R$(amount + r.cdb.net)}${pro ? ` · ganho bruto ${R$(r.cdb.gross)} · IR ${R$(r.cdb.ir)}${r.cdb.iof ? ` · IOF ${R$(r.cdb.iof)}` : ""}` : " · já descontado o IR"}`}>
          <Num value={r.cdb.net} fmt={R$} />
        </Out>
        <Out label="LCI/LCA · ganho líquido" big tone={r.winner === "LCI/LCA" ? "up" : ""} hint={`saldo líquido ${R$(amount + r.lci.net)} · ${lciTax ? (pro ? `IR de 5% ${R$(r.lci.ir)} (Lei 15.588/2026)` : "já descontado o IR de 5%") : "isento de IR"}`}>
          <Num value={r.lci.net} fmt={R$} />
        </Out>
        {pro && <>
          <Out label="CDB equivalente à LCI" hint={<Formula>% que iguala o líquido: ((1 + bruto)^(1/du) − 1) ÷ CDI diário, bruto = líquido LCI ÷ ((1 − IR)(1 − IOF))</Formula>}><Num value={r.cdbEquivalent * 100} fmt={(v) => `${num(v, 2)}% CDI`} /></Out>
          <Out label="LCI equivalente ao CDB" hint={<Formula>% da LCI cujo líquido iguala o do CDB, com capitalização diária</Formula>}><Num value={r.lciEquivalent * 100} fmt={(v) => `${num(v, 2)}% CDI`} /></Out>
          <Out label="CDB líquido a.a. / real" hint="real = acima do IPCA (Fisher)">{pct(r.cdb.netAnnual)} / {pct(r.cdb.realAnnual)}</Out>
          <Out label="LCI a.a. / real">{pct(r.lci.netAnnual)} / {pct(r.lci.realAnnual)}</Out>
        </>}
      </div>
      {fromChat && (
        <p className="tool-note">Conta aberta a partir do FinAgent (cenário {fromChat.cenario}). CDI de {num(cdiIn, 2)}% a.a.{fromChat.ref ? `, referência ${fromChat.ref}` : ""}; mesma convenção: ano de 252 dias úteis e 365 corridos.</p>
      )}
      <Verdict tone="good">
        {r.diff < 0.01 ? "Os dois rendem praticamente o mesmo." : <>Neste prazo, <strong>{r.winner}</strong> rende <strong>{R$(r.diff)}</strong> a mais. </>}
        {!pro && ` Para empatar com essa LCI, um CDB precisaria pagar ${num(r.cdbEquivalent * 100, 2)}% do CDI.`}
        {days < 180 && " Atenção: LCI e LCA novas têm prazo mínimo de 6 meses, então para esse prazo a comparação é só teórica."}
        {days < 30 && " CDB resgatado antes de 30 dias paga IOF sobre o rendimento."}
      </Verdict>
      <button type="button" className="btn btn-sm tool-ask" onClick={askAgent}>Perguntar ao FinAgent sobre este CDB →</button>
      {pro && (
        <details className="tool-more" open>
          <summary>Prefixado × IPCA+: inflação implícita</summary>
          <div className="tool-grid">
            <Field label="Prefixado" suffix="% a.a." value={pre} onChange={setPre} step={0.1} />
            <Field label="IPCA + juro real" suffix="% a.a." value={real} onChange={setReal} step={0.1} />
            <Out label="Inflação implícita (breakeven)" hint={<Formula>(1 + pré) ÷ (1 + real) − 1</Formula>}><Num value={be} fmt={(v) => pct(v)} /></Out>
          </div>
          <p className="dim">Se o IPCA médio até o vencimento ficar acima de {pct(be)}, o IPCA+ rende mais; abaixo, o prefixado vence.
            Hoje o IPCA de 12 meses está em {pct(ipca)}.</p>
        </details>
      )}
    </Tool>
  );
}

// ───────────────────────── 2. Renda passiva / independência financeira ─────────────────────────

export function PassiveIncomeTool({ cdi, ipca }: Rates) {
  const pro = useMode() === "pro";
  const defReal = Math.max(0.02, Math.min(0.08, (1 + cdi * 0.85) / (1 + ipca) - 1));
  const [income, setIncome] = useState(5000);
  const [current, setCurrent] = useState(50000);
  const [monthly, setMonthly] = useState(2000);
  const [realIn, setReal] = useState(+(defReal * 100).toFixed(1));
  const [plan, setPlan] = useState<"perp" | "dep">("perp");
  const [years, setYears] = useState(30);
  const [swr, setSwr] = useState(4);
  const r = useMemo(() => passiveIncome({ income, realRate: realIn / 100, current, monthly, years: pro && plan === "dep" ? years : null, swr: pro ? swr / 100 : null }), [income, realIn, current, monthly, years, swr, pro, plan]);
  const sens = pro ? [0.03, 0.04, 0.05, 0.06, 0.07].map((rr) => ({ rr, cap: passiveIncome({ income, realRate: rr, current, monthly, years: plan === "dep" ? years : null }) })) : [];

  return (
    <Tool id="renda-passiva" title="Renda passiva" tag="Planejamento"
      intro={pro ? "Patrimônio-alvo por perpetuidade real, por consumo do principal (anuidade) e pela regra de retirada segura, com sensibilidade ao juro real." : "Quanto você precisa juntar para viver de renda, e em quanto tempo chega lá."}
      foot={<>Valores em reais de hoje: a conta usa o juro real (acima da inflação). Sugestão inicial: 85% do CDI (perto do CDI depois do IR) descontada a inflação ≈ {pct(defReal, 1)} a.a.</>}>
      <div className="tool-grid">
        <Field label="Renda mensal desejada" prefix="R$" value={income} onChange={setIncome} step={500} />
        <Field label="Já tenho investido" prefix="R$" value={current} onChange={setCurrent} step={5000} />
        <Field label="Consigo aportar por mês" prefix="R$" value={monthly} onChange={setMonthly} step={100} />
        <Field label="Juro real esperado" suffix="% a.a." value={realIn} onChange={setReal} step={0.25} max={30} help={pro ? undefined : "Quanto o dinheiro rende acima da inflação"} />
        {pro && <>
          <Seg label="Estratégia" value={plan} onChange={setPlan} options={[["perp", "Viver só dos juros"], ["dep", "Consumir o patrimônio"]]} />
          {plan === "dep" && <Field label="Por quantos anos" suffix="anos" value={years} onChange={(v) => setYears(Math.max(1, Math.round(v)))} max={80} />}
          <Field label="Taxa de retirada segura" suffix="% a.a." value={swr} onChange={setSwr} step={0.25} />
        </>}
      </div>
      <div className="tool-out">
        <Out label="Patrimônio necessário" big hint={pro ? <Formula>{plan === "dep" ? "PV = renda × [1 − (1+i)⁻ⁿ] ÷ i" : "PV = renda ÷ i mensal real"}</Formula> : "para gerar essa renda sem perder poder de compra"}>
          {Number.isFinite(r.target) ? <Num value={r.target} fmt={R$0} /> : "sem solução finita"}
        </Out>
        <Out label="Tempo até chegar" big tone={Number.isFinite(r.months) ? "up" : "down"}>{months(r.months)}</Out>
        {pro && <>
          <Out label={`Pela regra dos ${num(swr, 1)}%`} hint={<Formula>renda × 12 ÷ taxa</Formula>}><Num value={r.bySwr ?? NaN} fmt={R$0} /></Out>
          <Out label="Juro real mensal">{pct(r.monthlyRate, 3)}</Out>
        </>}
      </div>
      <Verdict tone={Number.isFinite(r.months) ? "good" : "warn"}>
        {!Number.isFinite(r.target)
          ? "Com juro real zero ou negativo, nenhum patrimônio finito paga essa renda para sempre sem encolher: a perpetuidade não tem solução. Use um prazo definido (modo avançado) ou um juro real positivo."
          : Number.isFinite(r.months)
          ? <>Juntando {R$0(monthly)} por mês, você chega a {R$0(r.target)} em <strong>{months(r.months)}</strong> e passa a receber {R$0(income)} por mês, em valores de hoje.</>
          : "Com esse aporte e esse juro real, a meta não é alcançada. Aumente o aporte, o prazo ou reduza a renda desejada."}
      </Verdict>
      {pro && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Sensibilidade ao juro real">
          <table>
            <thead><tr><th>Juro real</th><th className="num">Patrimônio</th><th className="num">Tempo</th></tr></thead>
            <tbody>{sens.map((s) => <tr key={s.rr}><td>{pct(s.rr, 0)} a.a.</td><td className="num">{R$0(s.cap.target)}</td><td className="num">{months(s.cap.months)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </Tool>
  );
}

// ───────────────────────── 3. Preço justo de ações ─────────────────────────

export function ValuationTool({ ipca }: Rates) {
  const pro = useMode() === "pro";
  const [price, setPrice] = useState(32);
  const [dps, setDps] = useState(2.4);
  const [eps, setEps] = useState(4.1);
  const [bvps, setBvps] = useState(28);
  const [minYield, setMinYield] = useState(6);
  const [beta, setBeta] = useState(1);
  const [erp, setErp] = useState(5);
  const [rf, setRf] = useState(+(ipca * 100 + 7).toFixed(1));
  const [g, setG] = useState(4);
  const k = capm(rf / 100, beta, erp / 100);
  const vals = {
    bazin: bazin(dps, minYield / 100),
    graham: graham(eps, bvps),
    gordon: gordon(dps, k, g / 100),
  };
  const fair = pro ? [vals.bazin, vals.graham, vals.gordon].filter(Number.isFinite) : [vals.bazin, vals.graham].filter(Number.isFinite);
  const avg = fair.length ? fair.reduce((s, v) => s + v, 0) / fair.length : NaN;
  const mos = marginOfSafety(avg, price);
  const dy = price > 0 ? dps / price : NaN;
  const pl = eps > 0 ? price / eps : NaN;
  const pvp = bvps > 0 ? price / bvps : NaN;
  const ig = impliedGrowth(price, dps, k);
  const ks = [k - 0.02, k - 0.01, k, k + 0.01, k + 0.02];
  const gs = [g / 100 - 0.02, g / 100 - 0.01, g / 100, g / 100 + 0.01];

  return (
    <Tool id="preco-justo" title="Preço justo de ações" tag="Valuation"
      intro={pro ? "Bazin, Graham e Gordon com custo de capital pelo CAPM, crescimento implícito no preço (DCF reverso) e grade de sensibilidade k × g." : "Três números da empresa dizem se o preço parece caro ou barato pelos métodos mais conhecidos."}
      foot="Métodos simplificados e sensíveis às premissas: servem para estudo, não para decidir sozinhos. Dados de exemplo; use os da empresa (RI ou demonstrativos).">
      <div className="tool-grid">
        <Field label="Preço da ação" prefix="R$" value={price} onChange={setPrice} step={0.5} />
        <Field label="Dividendos por ação (12 meses)" prefix="R$" value={dps} onChange={setDps} step={0.1} />
        <Field label="Lucro por ação (LPA)" prefix="R$" value={eps} onChange={setEps} step={0.1} min={-1000} />
        <Field label="Valor patrimonial por ação (VPA)" prefix="R$" value={bvps} onChange={setBvps} step={0.5} />
        {pro && <>
          <Field label="Yield mínimo (Bazin)" suffix="%" value={minYield} onChange={setMinYield} step={0.5} />
          <Field label="Juro livre de risco real + inflação" suffix="% a.a." value={rf} onChange={setRf} step={0.25} help="Ex.: taxa do Tesouro IPCA+ longo + IPCA" />
          <Field label="Beta" value={beta} onChange={setBeta} step={0.05} />
          <Field label="Prêmio de risco de mercado" suffix="%" value={erp} onChange={setErp} step={0.25} />
          <Field label="Crescimento perpétuo dos dividendos" suffix="% a.a." value={g} onChange={setG} step={0.25} min={-10} />
        </>}
      </div>
      <div className="tool-out">
        <Out label="Bazin" hint={pro ? <Formula>DPA ÷ {minYield}%</Formula> : "pelos dividendos"}><Num value={vals.bazin} fmt={R$} /></Out>
        <Out label="Graham" hint={pro ? <Formula>√(22,5 × LPA × VPA)</Formula> : "pelo lucro e patrimônio"}><Num value={vals.graham} fmt={R$} /></Out>
        {pro && <Out label="Gordon (DDM)" hint={<Formula>D₁ ÷ (k − g), k = {pct(k, 1)}</Formula>}><Num value={vals.gordon} fmt={R$} /></Out>}
        <Out label="Margem de segurança" big tone={mos > 0 ? "up" : "down"} hint={`média dos métodos: ${R$(avg)}`}><Num value={mos} fmt={(v) => pct(v, 1)} /></Out>
        {pro && <>
          <Out label="DY · P/L · P/VP">{pct(dy, 1)} · {num(pl, 1)} · {num(pvp, 2)}</Out>
          <Out label="Crescimento implícito no preço" hint="g que o mercado precifica com esse k">{pct(ig, 1)} a.a.</Out>
        </>}
      </div>
      <Verdict tone={mos > 0.15 ? "good" : mos < 0 ? "warn" : "info"}>
        {!Number.isFinite(mos) ? "Informe lucro e patrimônio positivos para calcular." :
          mos > 0.15 ? `O preço está ${pct(mos, 0)} abaixo da média dos métodos: parece descontado por esses critérios. Confira a qualidade e o endividamento da empresa antes de tirar conclusões.` :
          mos < 0 ? `O preço está ${pct(-mos, 0)} acima da média dos métodos: parece caro por esses critérios, ou o mercado espera mais crescimento.` :
          "O preço está perto do valor pelos métodos: sem desconto relevante."}
      </Verdict>
      {pro && Number.isFinite(vals.gordon) && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Sensibilidade do preço justo de Gordon">
          <table className="sens">
            <thead><tr><th>k \ g</th>{gs.map((x) => <th key={x} className="num">{pct(x, 1)}</th>)}</tr></thead>
            <tbody>{ks.map((kk) => (
              <tr key={kk}><th>{pct(kk, 1)}</th>{gs.map((gg) => {
                const v = gordon(dps, kk, gg);
                return <td key={gg} className={`num ${Number.isFinite(v) ? (v > price ? "up" : "down") : ""}`}>{Number.isFinite(v) ? R$(v) : "k ≤ g"}</td>;
              })}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Tool>
  );
}
