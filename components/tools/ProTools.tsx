"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { TesouroBond } from "@/lib/tesouro";
import { breakeven, capm, dcf2, forwardRate, monteCarlo, wacc } from "@/lib/tools";
import { Field, Formula, LineChart, Num, Out, R$, R$0, Seg, Tool, Verdict, num, pct, useMode } from "./kit";

type Rates = { cdi: number; ipca: number; selic: number };

// ───────────────────────── DCF ─────────────────────────

export function DcfTool({ ipca }: Rates) {
  const pro = useMode() === "pro";
  const [fcf0, setFcf0] = useState(1200); // R$ milhões
  const [g1, setG1] = useState(8);
  const [years, setYears] = useState(5);
  const [g2, setG2] = useState(4);
  const [rSimple, setRSimple] = useState(14);
  const [rf, setRf] = useState(+(ipca * 100 + 7).toFixed(1));
  const [beta, setBeta] = useState(1);
  const [erp, setErp] = useState(5);
  const [kd, setKd] = useState(14);
  const [dw, setDw] = useState(30);
  const [tax, setTax] = useState(34);
  const [netDebt, setNetDebt] = useState(3000);
  const [shares, setShares] = useState(800); // milhões
  const [price, setPrice] = useState(14);

  const ke = capm(rf / 100, beta, erp / 100);
  const r = pro ? wacc(ke, kd / 100, dw / 100, tax / 100) : rSimple / 100;
  const v = dcf2({ fcf0, g1: g1 / 100, years, g2: g2 / 100, r, netDebt, shares });
  const upside = v ? v.perShare / price - 1 : NaN;
  const rs = [r - 0.02, r - 0.01, r, r + 0.01, r + 0.02];
  const gs = [g2 / 100 - 0.01, g2 / 100 - 0.005, g2 / 100, g2 / 100 + 0.005, g2 / 100 + 0.01];

  return (
    <Tool id="dcf" title="Valuation por fluxo de caixa descontado" tag="DCF · FCFF"
      intro={pro ? "Fluxo de caixa livre para a firma em dois estágios, custo de capital pelo WACC (Ke via CAPM), valor terminal de Gordon e grade de sensibilidade WACC × g." : "Quanto vale a empresa hoje pelo caixa que ela deve gerar no futuro, trazido a valor presente."}
      foot={<>Método de Damodaran e de Ross, Westerfield e Jaffe. Valores em R$ milhões, exceto por ação. Use o fluxo de caixa livre das demonstrações (CVM/RI): caixa operacional − investimentos. Dados de exemplo.</>}>
      <div className="tool-grid">
        <Field label="Fluxo de caixa livre atual" prefix="R$" suffix="mi" value={fcf0} onChange={setFcf0} step={50} min={-1e7} />
        <Field label="Crescimento no 1º estágio" suffix="% a.a." value={g1} onChange={setG1} step={0.5} min={-50} />
        <Field label="Anos do 1º estágio" value={years} onChange={(x) => setYears(Math.round(x))} step={1} min={1} max={20} />
        <Field label="Crescimento perpétuo" suffix="% a.a." value={g2} onChange={setG2} step={0.25} min={-5} help="Nominal; costuma ficar perto da inflação + crescimento do PIB" />
        {!pro && <Field label="Taxa de desconto" suffix="% a.a." value={rSimple} onChange={setRSimple} step={0.25} />}
        {pro && <>
          <Field label="Taxa livre de risco nominal" suffix="% a.a." value={rf} onChange={setRf} step={0.25} help="Ex.: IPCA+ longo + IPCA esperado" />
          <Field label="Beta alavancado" value={beta} onChange={setBeta} step={0.05} />
          <Field label="Prêmio de risco de mercado" suffix="%" value={erp} onChange={setErp} step={0.25} />
          <Field label="Custo da dívida (antes do IR)" suffix="% a.a." value={kd} onChange={setKd} step={0.25} />
          <Field label="Peso da dívida D/(D+E)" suffix="%" value={dw} onChange={setDw} step={5} max={95} />
          <Field label="Alíquota de IR + CSLL" suffix="%" value={tax} onChange={setTax} step={1} max={60} />
        </>}
        <Field label="Dívida líquida" prefix="R$" suffix="mi" value={netDebt} onChange={setNetDebt} step={100} min={-1e7} help="Negativa se houver caixa líquido" />
        <Field label="Número de ações" suffix="mi" value={shares} onChange={setShares} step={10} min={0.001} />
        <Field label="Preço atual da ação" prefix="R$" value={price} onChange={setPrice} step={0.5} />
      </div>
      {v ? (
        <>
          <div className="tool-out">
            <Out label="Valor por ação" big tone={upside > 0 ? "up" : "down"} hint={`${upside >= 0 ? "potencial de" : "acima do valor em"} ${pct(Math.abs(upside), 1)}`}><Num value={v.perShare} fmt={R$} /></Out>
            <Out label="Valor da firma (EV)" hint="presente dos fluxos + terminal">{R$0(v.ev)} mi</Out>
            <Out label="Valor do acionista" hint="EV − dívida líquida">{R$0(v.equity)} mi</Out>
            <Out label="Peso do valor terminal" hint={v.tvShare > 0.75 ? "alto: o resultado depende muito da perpetuidade" : "parte do valor que vem da perpetuidade"} tone={v.tvShare > 0.75 ? "down" : ""}>{pct(v.tvShare, 0)}</Out>
            {pro && <>
              <Out label="Ke (CAPM) · WACC" hint={<Formula>Ke = rf + β × ERP · WACC = E/V·Ke + D/V·Kd·(1−t)</Formula>}>{pct(ke, 2)} · {pct(r, 2)}</Out>
              <Out label="Múltiplo implícito de saída" hint="valor terminal ÷ FCF do último ano">{num(v.exitMultiple, 1)}x FCF</Out>
            </>}
          </div>
          <Verdict tone={upside > 0.2 ? "good" : upside < 0 ? "warn" : "info"}>
            {upside > 0.2 ? `Com essas premissas, a ação vale ${pct(upside, 0)} a mais que o preço. Teste premissas mais conservadoras antes de concluir.` :
              upside < 0 ? `Com essas premissas, o preço já está ${pct(-upside, 0)} acima do valor estimado: o mercado espera mais crescimento ou um risco menor.` :
              "O preço está próximo do valor estimado com essas premissas."}
          </Verdict>
          {pro && (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Sensibilidade do valor por ação ao WACC e ao crescimento perpétuo">
              <table className="sens">
                <thead><tr><th>WACC \ g</th>{gs.map((x) => <th key={x} className="num">{pct(x, 1)}</th>)}</tr></thead>
                <tbody>{rs.map((rr) => (
                  <tr key={rr}><th>{pct(rr, 1)}</th>{gs.map((gg) => {
                    const s = dcf2({ fcf0, g1: g1 / 100, years, g2: gg, r: rr, netDebt, shares });
                    return <td key={gg} className={`num ${s ? (s.perShare > price ? "up" : "down") : ""}`}>{s ? R$(s.perShare) : "r ≤ g"}</td>;
                  })}</tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      ) : <Verdict tone="warn">A taxa de desconto precisa ser maior que o crescimento perpétuo, e o número de ações maior que zero.</Verdict>}
    </Tool>
  );
}

// ───────────────────────── Monte Carlo ─────────────────────────

const MC_CLASSES = [
  { name: "Renda fixa (IPCA+)", weight: 50, mu: 5.5, vol: 4 },
  { name: "Ações Brasil", weight: 30, mu: 6, vol: 25 },
  { name: "Ações exterior (em R$)", weight: 20, mu: 5, vol: 18 },
];

export function MonteCarloTool() {
  const pro = useMode() === "pro";
  const [initial, setInitial] = useState(50000);
  const [monthly, setMonthly] = useState(1500);
  const [years, setYears] = useState(20);
  const [mu, setMu] = useState(5);
  const [vol, setVol] = useState(12);
  const [goal, setGoal] = useState(1000000);
  const [paths, setPaths] = useState<"1000" | "5000" | "10000">("1000");
  const [preset, setPreset] = useState<"cons" | "mod" | "arr">("mod");
  const [model, setModel] = useState<"one" | "multi">("one");
  const [classes, setClasses] = useState(MC_CLASSES);
  const [rho, setRho] = useState({ ab: 0.2, ac: -0.1, bc: 0.3 });
  const pick = (p: "cons" | "mod" | "arr") => {
    setPreset(p);
    const m = { cons: [3.5, 5], mod: [5, 12], arr: [6.5, 20] }[p];
    setMu(m[0]); setVol(m[1]);
  };
  const multi = pro && model === "multi";
  const setCls = (i: number, k: "weight" | "mu" | "vol", v: number) => setClasses((c) => c.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const wTotal = classes.reduce((a, x) => a + x.weight, 0);
  const corr = [[1, rho.ab, rho.ac], [rho.ab, 1, rho.bc], [rho.ac, rho.bc, 1]];
  const deferredPaths = useDeferredValue(paths);
  const sim = useMemo(() => monteCarlo({
    initial, monthly, years, mu: mu / 100, vol: vol / 100, goal, paths: pro ? Number(deferredPaths) : 1000,
    ...(multi && wTotal > 0 ? { assets: classes.map((c) => ({ name: c.name, weight: c.weight, mu: c.mu / 100, vol: c.vol / 100 })), corr } : {}),
  }), // eslint-disable-next-line react-hooks/exhaustive-deps
  [initial, monthly, years, mu, vol, goal, deferredPaths, pro, multi, classes, rho.ab, rho.ac, rho.bc, wTotal]);

  return (
    <Tool id="monte-carlo" title="Simulação de Monte Carlo do patrimônio" tag="Estocástico"
      intro={pro ? "Até 10.000 trajetórias com retornos mensais lognormais, uma taxa só ou carteira com três classes correlacionadas (Cholesky) e rebalanceamento mensal. Faixa P10–P90, chance de atingir a meta, drawdown e teste de convergência." : "Em vez de uma conta com rendimento fixo, simulamos mil futuros possíveis para mostrar a faixa de resultados e a chance de chegar à meta."}
      foot="Valores em reais de hoje (retorno real, acima da inflação). Premissas de retorno, volatilidade e correlação são hipóteses editáveis, não previsões; o mercado real tem quedas mais extremas que a distribuição normal (caudas grossas) e correlações que mudam nas crises. Semente fixa: resultados reproduzíveis.">
      {!multi && <Seg label="Carteira de referência" value={preset} onChange={pick} options={[["cons", "Conservadora"], ["mod", "Moderada"], ["arr", "Arrojada"]]} />}
      <div className="tool-grid">
        <Field label="Patrimônio inicial" prefix="R$" value={initial} onChange={setInitial} step={1000} />
        <Field label="Aporte mensal" prefix="R$" value={monthly} onChange={setMonthly} step={100} />
        <Field label="Prazo" suffix="anos" value={years} onChange={(x) => setYears(Math.max(1, Math.round(x)))} step={1} min={1} max={50} />
        <Field label="Meta (em reais de hoje)" prefix="R$" value={goal} onChange={setGoal} step={10000} />
        {pro && <>
          <Seg label="Modelo" value={model} onChange={setModel} options={[["one", "Uma taxa"], ["multi", "3 classes correlacionadas"]]} />
          {!multi && <>
            <Field label="Retorno real esperado" suffix="% a.a." value={mu} onChange={setMu} step={0.25} min={-10} />
            <Field label="Volatilidade anual" suffix="%" value={vol} onChange={setVol} step={0.5} min={0} max={80} />
          </>}
          <Seg label="Trajetórias" value={paths} onChange={setPaths} options={[["1000", "1.000"], ["5000", "5.000"], ["10000", "10.000"]]} />
        </>}
      </div>
      {multi && (
        <div className="mc-classes">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Classes de ativos da simulação">
            <table>
              <thead><tr><th>Classe</th><th className="num">Peso %</th><th className="num">Retorno real % a.a.</th><th className="num">Volatilidade % a.a.</th></tr></thead>
              <tbody>{classes.map((c, i) => (
                <tr key={c.name}><td>{c.name}</td>
                  {(["weight", "mu", "vol"] as const).map((k) => (
                    <td key={k} className="num"><input className="mc-in" type="number" inputMode="decimal" step={k === "weight" ? 5 : 0.5} min={k === "mu" ? -20 : 0} max={k === "weight" ? 100 : 80}
                      aria-label={`${c.name}: ${k === "weight" ? "peso" : k === "mu" ? "retorno real" : "volatilidade"}`} value={c[k]}
                      onChange={(e) => setCls(i, k, Number(e.target.value) || 0)} /></td>
                  ))}</tr>
              ))}</tbody>
            </table>
          </div>
          <div className="tool-grid">
            <Field label="Correlação RF × Ações BR" value={rho.ab} onChange={(v) => setRho((r) => ({ ...r, ab: Math.max(-0.99, Math.min(0.99, v)) }))} step={0.05} min={-0.99} max={0.99} decimals={2} />
            <Field label="Correlação RF × Exterior" value={rho.ac} onChange={(v) => setRho((r) => ({ ...r, ac: Math.max(-0.99, Math.min(0.99, v)) }))} step={0.05} min={-0.99} max={0.99} decimals={2} />
            <Field label="Correlação Ações BR × Exterior" value={rho.bc} onChange={(v) => setRho((r) => ({ ...r, bc: Math.max(-0.99, Math.min(0.99, v)) }))} step={0.05} min={-0.99} max={0.99} decimals={2} />
          </div>
          {Math.abs(wTotal - 100) > 0.01 && <p className="dim mc-note">Pesos somam {num(wTotal, 0)}%: a simulação os normaliza para 100%.</p>}
          {sim?.portfolio && <p className="dim mc-note">Carteira implícita: retorno real ≈ {pct(sim.portfolio.mu, 2)} a.a., volatilidade ≈ {pct(sim.portfolio.vol, 2)} a.a. (<Formula>σₚ = √(Σᵢ Σⱼ wᵢ wⱼ σᵢ σⱼ ρᵢⱼ)</Formula>).</p>}
        </div>
      )}
      {!sim ? <Verdict tone="warn">Essas correlações não formam uma matriz válida (não é positiva definida). Ajuste algum valor, por exemplo aproximando as três de zero.</Verdict> : <>
        <div className="tool-out">
          <Out label="Chance de atingir a meta" big tone={sim.probGoal >= 0.7 ? "up" : sim.probGoal < 0.4 ? "down" : ""} hint={pro ? `± ${num(sim.probSe * 196, 1)} p.p. (IC 95%)` : undefined}><Num value={sim.probGoal} fmt={(x) => pct(x, 0)} /></Out>
          <Out label="Cenário mediano (P50)" hint="metade dos cenários termina acima">{R$0(sim.p50)}</Out>
          <Out label="Cenário ruim (P10)" hint="9 em cada 10 terminam acima">{R$0(sim.p10)}</Out>
          <Out label="Cenário bom (P90)">{R$0(sim.p90)}</Out>
          {pro && <>
            <Out label="P5 · total aportado">{R$0(sim.p5)} · {R$0(sim.invested)}</Out>
            <Out label="Chance de terminar abaixo do aportado" tone={sim.probLoss > 0.1 ? "down" : ""}>{pct(sim.probLoss, 1)}</Out>
            <Out label="Maior queda típica no caminho" hint="mediana do drawdown máximo">{pct(sim.ddMedian, 0)}</Out>
            <Out label="Convergência" hint={`com metade das trajetórias: meta ${pct(sim.halfProbGoal, 1)} · P50 ${R$0(sim.halfP50)}`}>
              {Math.abs(sim.halfProbGoal - sim.probGoal) < 0.01 && Math.abs(sim.halfP50 / sim.p50 - 1) < 0.01 ? "estável" : "aumente as trajetórias"}
            </Out>
            <Out label="Parâmetros" hint={<Formula>{multi ? "Rₚ = Σ wᵢ(e^((μᵢ − σᵢ²/2)Δt + σᵢ√Δt·(L·Z)ᵢ) − 1)" : "Vₜ = Vₜ₋₁ · e^((μ − σ²/2)Δt + σ√Δt·Z) + aporte"}</Formula>}>{sim.paths.toLocaleString("pt-BR")} trajetórias</Out>
          </>}
        </div>
        <LineChart label="Faixa de patrimônio por ano: percentis 10, 50 e 90" fmtY={(x) => R$0(x)}
          series={[
            { name: "P90", cls: "tc-b", data: sim.bands.map((b) => b.p90) },
            { name: "P50", cls: "tc-a", data: sim.bands.map((b) => b.p50) },
            { name: "P10", cls: "tc-dd", data: sim.bands.map((b) => b.p10) },
          ]} />
        <p className="tool-key"><span><i className="tc-b" />P90</span><span><i className="tc-a" />Mediana</span><span><i className="tc-dd" style={{ borderColor: "var(--bad)" }} />P10</span></p>
        <Verdict tone={sim.probGoal >= 0.7 ? "good" : sim.probGoal < 0.4 ? "warn" : "info"}>
          {sim.probGoal >= 0.7 ? `Em ${pct(sim.probGoal, 0)} dos cenários a meta é atingida: o plano é robusto com essas premissas.` :
            sim.probGoal < 0.4 ? `Só ${pct(sim.probGoal, 0)} dos cenários chegam à meta. Aumentar o aporte ou o prazo costuma ajudar mais que buscar retorno com mais risco.` :
            `A meta é atingida em ${pct(sim.probGoal, 0)} dos cenários: o resultado depende bastante do comportamento do mercado.`}
        </Verdict>
      </>}
    </Tool>
  );
}

// ───────────────────────── Estrutura a termo ─────────────────────────

export function TermStructureTool({ bonds, source, ipca }: { bonds: TesouroBond[]; source: string | null; ipca: number }) {
  const pro = useMode() === "pro";
  const years = (iso: string) => (new Date(iso).getTime() - Date.now()) / (365.25 * 86400e3);
  const pre = bonds.filter((b) => /^Tesouro Prefixado \d{4}$/.test(b.name)).map((b) => ({ ...b, t: years(b.maturity) })).filter((b) => b.t > 0.1).sort((a, b) => a.t - b.t);
  const real = bonds.filter((b) => /^Tesouro IPCA\+ \d{4}$/.test(b.name)).map((b) => ({ ...b, t: years(b.maturity) })).filter((b) => b.t > 0.1).sort((a, b) => a.t - b.t);
  const rows = pre.map((p, i) => {
    const r = [...real].sort((a, b) => Math.abs(a.t - p.t) - Math.abs(b.t - p.t))[0];
    const be = r && Math.abs(r.t - p.t) <= 2.5 ? breakeven(p.buyRate / 100, r.buyRate / 100) : NaN;
    const prev = pre[i - 1];
    const fwd = prev ? forwardRate(prev.buyRate / 100, prev.t, p.buyRate / 100, p.t) : NaN;
    return { p, r, be, fwd, prev };
  });
  const longBe = rows.filter((x) => Number.isFinite(x.be)).at(-1);

  return (
    <Tool id="curva" title="Estrutura a termo e inflação implícita" tag="Ao vivo · Tesouro"
      intro={pro ? "Vértices da curva prefixada e da curva real (IPCA+) do Tesouro Direto, inflação implícita (breakeven) por prazo e taxas a termo entre vértices consecutivos." : "Quanto o mercado está cobrando para emprestar ao governo em cada prazo, e qual inflação ele espera embutida nessas taxas."}
      foot={<>Fonte: {source ?? "Tesouro Direto"}. Taxas de compra de títulos sem cupom. Inflação implícita = (1 + prefixado) ÷ (1 + IPCA+) − 1, com o IPCA+ de vencimento mais próximo (até 2,5 anos de diferença); inclui prêmio de risco, não é previsão exata.</>}>
      {rows.length === 0 ? <Verdict tone="warn">Taxas do Tesouro indisponíveis agora. Tente de novo em alguns minutos.</Verdict> : (
        <>
          <div className="tool-out">
            {longBe && <Out label={`Inflação implícita até ${longBe.p.maturity.slice(0, 4)}`} big tone={longBe.be > ipca ? "down" : "up"} hint={`IPCA dos últimos 12 meses: ${pct(ipca, 2)}`}>{pct(longBe.be, 2)} a.a.</Out>}
            <Out label="Prefixado mais curto · mais longo">{pct(pre[0].buyRate / 100, 2)} · {pct(pre.at(-1)!.buyRate / 100, 2)}</Out>
            {real.length > 0 && <Out label="Juro real mais curto · mais longo">{pct(real[0].buyRate / 100, 2)} · {pct(real.at(-1)!.buyRate / 100, 2)}</Out>}
            <Out label="Inclinação da curva prefixada" hint="longo − curto, em pontos percentuais" tone={pre.at(-1)!.buyRate < pre[0].buyRate ? "down" : ""}>
              {num(pre.at(-1)!.buyRate - pre[0].buyRate, 2)} p.p. {pre.at(-1)!.buyRate < pre[0].buyRate ? "(invertida)" : ""}
            </Out>
          </div>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Vértices da curva de juros">
            <table className="sens">
              <thead><tr><th>Vértice</th><th className="num">Prazo</th><th className="num">Prefixado</th><th>IPCA+ comparado</th><th className="num">Inflação implícita</th>{pro && <th className="num">Taxa a termo</th>}</tr></thead>
              <tbody>{rows.map(({ p, r, be, fwd, prev }) => (
                <tr key={p.name}>
                  <th>{p.maturity.slice(0, 4)}</th>
                  <td className="num">{num(p.t, 1)} anos</td>
                  <td className="num">{pct(p.buyRate / 100, 2)}</td>
                  <td>{r && Number.isFinite(be) ? `${r.name.replace("Tesouro ", "")}: ${pct(r.buyRate / 100, 2)}` : "—"}</td>
                  <td className={`num ${Number.isFinite(be) ? (be > ipca ? "down" : "up") : ""}`}>{Number.isFinite(be) ? pct(be, 2) : "—"}</td>
                  {pro && <td className="num" title={prev ? `Taxa implícita entre ${prev.maturity.slice(0, 4)} e ${p.maturity.slice(0, 4)}` : ""}>{Number.isFinite(fwd) ? pct(fwd, 2) : "—"}</td>}
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Verdict tone="info">
            {longBe ? `O mercado precifica inflação de cerca de ${pct(longBe.be, 1)} ao ano até ${longBe.p.maturity.slice(0, 4)}. Se você espera inflação acima disso, o IPCA+ tende a render mais que o prefixado nesse prazo; abaixo, o prefixado tende a ganhar.` : "Sem pares de prefixado e IPCA+ com prazos próximos agora."}
            {pro && " Taxas a termo mostram o juro que o mercado embute para cada intervalo futuro: são a referência para avaliar se vale alongar o prazo."}
          </Verdict>
        </>
      )}
    </Tool>
  );
}
