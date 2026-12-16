"use client";

import { useMemo, useState } from "react";
import { amortize, parseReturns, performance, positionSize, rateShock, toAnnual, toMonthly } from "@/lib/tools";
import { Field, Formula, LineChart, Num, Out, R$, R$0, Seg, Tool, Verdict, months, num, pct, useMode } from "./kit";

type Rates = { cdi: number; ipca: number; selic: number };

// ───────────────────────── 4. Financiamento SAC × Price ─────────────────────────

export function LoanTool() {
  const pro = useMode() === "pro";
  const [pv, setPv] = useState(300000);
  const [rateA, setRateA] = useState(11.5);
  const [years, setYears] = useState(30);
  const [fee, setFee] = useState(120);
  const [extra, setExtra] = useState(0);
  const i = toMonthly(rateA / 100), n = Math.max(1, Math.round(years * 12));
  const f = pro ? fee : 0, x = pro ? extra : 0;
  const price = useMemo(() => amortize({ pv, i, n, system: "price", fee: f, extra: x }), [pv, i, n, f, x]);
  const sac = useMemo(() => amortize({ pv, i, n, system: "sac", fee: f, extra: x }), [pv, i, n, f, x]);
  const cheaper = sac.totalPaid <= price.totalPaid ? "SAC" : "Price";
  const step = Math.max(1, Math.round(Math.max(price.months, sac.months) / 60));
  const pick = (rows: typeof price.rows, k: "balance" | "payment") => [pv, ...rows.filter((_, j) => j % step === 0).map((r) => r[k])];

  return (
    <Tool id="financiamento" title="Financiamento: SAC × Price" tag="Crédito"
      intro={pro ? "Tabelas SAC e Price com taxas fixas mensais, amortização extra recorrente e Custo Efetivo Total (TIR dos fluxos)." : "Compare as duas tabelas mais usadas em financiamentos: quanto você paga de parcela e de juros no total."}
      foot="Taxa efetiva anual convertida para mensal. Não inclui correção do saldo por TR/IPCA nem variação do seguro com a idade.">
      <div className="tool-grid">
        <Field label="Valor financiado" prefix="R$" value={pv} onChange={setPv} step={10000} />
        <Field label="Juros" suffix="% a.a." value={rateA} onChange={setRateA} step={0.25} max={300} help={`${pct(i, 3)} ao mês`} />
        <Field label="Prazo" suffix="anos" value={years} onChange={setYears} step={1} max={40} />
        {pro && <>
          <Field label="Seguros e taxas mensais" prefix="R$" value={fee} onChange={setFee} step={10} help="MIP, DFI e tarifa de administração" />
          <Field label="Amortização extra por mês" prefix="R$" value={extra} onChange={setExtra} step={100} help="Reduz o prazo" />
        </>}
      </div>
      <div className="tool-out tool-out-2">
        {([["SAC", sac], ["Price", price]] as const).map(([name, t]) => (
          <div key={name} className={`loan-col${cheaper === name ? " is-best" : ""}`}>
            <h4>{name}{cheaper === name && <span className="tool-tag">menor custo</span>}</h4>
            <Out label="1ª parcela" big><Num value={t.rows[0]?.payment ?? 0} fmt={R$} /></Out>
            <Out label="Última parcela"><Num value={t.rows.at(-1)?.payment ?? 0} fmt={R$} /></Out>
            <Out label="Total de juros"><Num value={t.totalInterest} fmt={R$0} /></Out>
            {pro && <>
              <Out label="Total pago"><Num value={t.totalPaid} fmt={R$0} /></Out>
              <Out label="CET" hint={<Formula>TIR dos fluxos</Formula>}>{pct(t.cet, 3)} a.m. · {pct(toAnnual(t.cet))} a.a.</Out>
              <Out label="Quitação">{months(t.months)}</Out>
            </>}
          </div>
        ))}
      </div>
      <Verdict tone="info">
        No SAC a parcela começa maior e cai todo mês; na Price ela fica igual. O SAC custa <strong>{R$0(Math.abs(price.totalInterest - sac.totalInterest))}</strong> {cheaper === "SAC" ? "a menos" : "a mais"} em juros,
        porque a dívida cai mais rápido. {pro && extra > 0 && `Com a amortização extra, a quitação cai para ${months(sac.months)} no SAC.`}
      </Verdict>
      {pro && (
        <LineChart label="Saldo devedor ao longo do tempo: SAC e Price" fmtY={R$0} zero
          series={[{ name: "SAC", cls: "tc-a", data: pick(sac.rows, "balance") }, { name: "Price", cls: "tc-b", data: pick(price.rows, "balance") }]} />
      )}
      {pro && <p className="tool-key"><i className="tc-a" />SAC <i className="tc-b" />Price · saldo devedor</p>}
    </Tool>
  );
}

// ───────────────────────── 5. Gestão de risco por operação ─────────────────────────

export function RiskTool() {
  const pro = useMode() === "pro";
  const [capital, setCapital] = useState(20000);
  const [risk, setRisk] = useState(1);
  const [entry, setEntry] = useState(25);
  const [stop, setStop] = useState(23.5);
  const [target, setTarget] = useState(29.5);
  const [lot, setLot] = useState<"1" | "100">("1");
  const [win, setWin] = useState(45);
  const [cost, setCost] = useState(0);
  const r = positionSize({ capital, riskPct: risk / 100, entry, stop, target, lot: Number(lot), winRate: pro ? win / 100 : null, costPerTrade: pro ? cost : 0 });

  return (
    <Tool id="risco" title="Quanto comprar sem arriscar demais" tag="Gestão de risco"
      intro={pro ? "Position sizing por risco fixo, relação risco/retorno, expectativa matemática, taxa de acerto de equilíbrio e fração de Kelly." : "Você define quanto aceita perder se der errado; a ferramenta diz quantas ações comprar."}
      foot="Stop não garante o preço de saída (gaps de abertura). IR sobre o lucro: 20% em day trade; 15% nas demais operações (vendas de ações até R$ 20 mil no mês são isentas, exceto day trade).">
      <div className="tool-grid">
        <Field label="Capital total" prefix="R$" value={capital} onChange={setCapital} step={1000} />
        <Field label="Perda máxima aceita" suffix="% do capital" value={risk} onChange={setRisk} step={0.25} max={100} />
        <Field label="Preço de entrada" prefix="R$" value={entry} onChange={setEntry} step={0.1} />
        <Field label="Stop (saída se der errado)" prefix="R$" value={stop} onChange={setStop} step={0.1} />
        <Field label="Alvo (saída se der certo)" prefix="R$" value={target} onChange={setTarget} step={0.1} />
        {pro && <>
          <Seg label="Lote" value={lot} onChange={setLot} options={[["1", "Fracionário (1)"], ["100", "Padrão (100)"]]} />
          <Field label="Taxa de acerto histórica" suffix="%" value={win} onChange={setWin} step={1} max={100} />
          <Field label="Custos por ordem" prefix="R$" value={cost} onChange={setCost} step={1} />
        </>}
      </div>
      <div className="tool-out">
        <Out label={r.long ? "Comprar" : "Vender a descoberto"} big><Num value={r.qty} fmt={(v) => `${Math.round(v)} ações`} /></Out>
        <Out label="Valor da posição" hint={`${pct(r.positionPct, 0)} do capital`}><Num value={r.position} fmt={R$} /></Out>
        <Out label="Se bater no stop" tone="down"><Num value={-r.lossMoney} fmt={R$} /></Out>
        <Out label="Se bater no alvo" tone="up"><Num value={r.gainMoney ?? 0} fmt={R$} /></Out>
        {pro && <>
          <Out label="Risco/retorno" hint={<Formula>(alvo − entrada) ÷ (entrada − stop)</Formula>}>{r.rr !== null ? `1 : ${num(r.rr, 2)}` : "—"}</Out>
          <Out label="Expectativa por operação" tone={(r.expectancyR ?? 0) > 0 ? "up" : "down"} hint={<Formula>p × R − (1 − p)</Formula>}>{r.expectancyR !== null ? `${num(r.expectancyR, 2)} R` : "—"}</Out>
          <Out label="Acerto mínimo para empatar" hint={<Formula>1 ÷ (1 + R)</Formula>}>{r.breakevenWin !== null ? pct(r.breakevenWin, 1) : "—"}</Out>
          <Out label="Kelly (fração do capital)" hint="use no máximo metade">{r.kelly !== null ? pct(Math.max(0, r.kelly), 1) : "—"}</Out>
        </>}
      </div>
      <Verdict tone={!r.validStop ? "warn" : (r.rr ?? 0) >= 2 ? "good" : "info"}>
        {!r.validStop ? "Confira os preços: o stop precisa ficar de um lado da entrada e o alvo do outro." :
          r.qty === 0 ? "Com esse risco, não dá para comprar nem uma unidade do lote escolhido." :
          <>{r.long ? "Comprando" : "Vendendo a descoberto"} <strong>{r.qty}</strong> ações, você perde no máximo {R$(r.lossMoney)} ({pct(r.lossMoney / capital, 1)} do capital) se der errado.
            {r.rr !== null && ` Para cada R$ 1 arriscado, o alvo paga R$ ${num(r.rr, 2)}.`}{r.limitedByCapital && " A quantidade foi limitada pelo capital disponível."}</>}
      </Verdict>
    </Tool>
  );
}

// ───────────────────────── 6. Marcação a mercado ─────────────────────────

export function BondTool({ ipca }: Rates) {
  const pro = useMode() === "pro";
  const [amount, setAmount] = useState(10000);
  const [years, setYears] = useState(6);
  const [rate, setRate] = useState(13.5);
  const [shock, setShock] = useState(1);
  const [kind, setKind] = useState<"zero" | "cupom">("zero");
  const [coupon, setCoupon] = useState(10);
  const c = pro && kind === "cupom" ? coupon / 100 : 0;
  const r = rateShock(years, rate / 100, shock / 100, c);
  const down = rateShock(years, rate / 100, -shock / 100, c);
  const shocks = [-3, -2, -1, -0.5, 0.5, 1, 2, 3];

  return (
    <Tool id="marcacao" title="Marcação a mercado" tag="Tesouro e títulos"
      intro={pro ? "Preço por fluxo de caixa descontado, duration de Macaulay e modificada, convexidade e choques paralelos de juros." : "Títulos prefixados e IPCA+ mudam de preço todo dia. Veja quanto o seu sobe ou cai se os juros mudarem antes do vencimento."}
      foot={<>Levando até o vencimento, você recebe a taxa contratada. A oscilação só vira ganho ou perda se vender antes. IPCA 12m: {pct(ipca)} · base 252 aproximada por anos corridos.</>}>
      <div className="tool-grid">
        <Field label="Valor no título" prefix="R$" value={amount} onChange={setAmount} step={1000} />
        <Field label="Anos até o vencimento" suffix="anos" value={years} onChange={(v) => setYears(Math.max(0.5, v))} step={0.5} min={0.5} max={40} />
        <Field label="Taxa do título hoje" suffix="% a.a." value={rate} onChange={setRate} step={0.1} help="Prefixado: taxa total · IPCA+: só o juro real" />
        <Field label="Se os juros mudarem" suffix="p.p." value={shock} onChange={setShock} step={0.25} max={10} />
        {pro && <>
          <Seg label="Fluxo" value={kind} onChange={setKind} options={[["zero", "Sem cupom (LTN, IPCA+ Principal)"], ["cupom", "Com juros semestrais (NTN-F, NTN-B)"]]} />
          {kind === "cupom" && <Field label="Cupom anual" suffix="% a.a." value={coupon} onChange={setCoupon} step={0.5} help="NTN-F: 10% · NTN-B: 6%" />}
        </>}
      </div>
      <div className="tool-out">
        <Out label={`Juros sobem ${num(shock, 2)} p.p.`} big tone="down" hint={R$(amount * r.exact)}><Num value={r.exact} fmt={(v) => pct(v, 2)} /></Out>
        <Out label={`Juros caem ${num(shock, 2)} p.p.`} big tone="up" hint={R$(amount * down.exact)}><Num value={down.exact} fmt={(v) => `+${pct(v, 2)}`} /></Out>
        {pro && <>
          <Out label="PU (face R$ 1.000)" hint={<Formula>Σ fluxo ÷ (1 + taxa)ᵗ</Formula>}><Num value={r.price} fmt={R$} /></Out>
          <Out label="Duration Macaulay / modificada">{num(r.macaulay, 2)} / {num(r.modified, 2)} anos</Out>
          <Out label="Convexidade">{num(r.convexity, 2)}</Out>
          <Out label="Aproximação D + C" hint={<Formula>−Dmod·Δy + ½·C·Δy²</Formula>}>{pct(r.approx, 2)}</Out>
        </>}
      </div>
      <Verdict tone="info">
        Quanto mais longo o título, mais o preço reage aos juros. Este título tem <strong>sensibilidade de {num(r.modified, 1)}</strong>: cada 1 ponto a mais de juros tira cerca de {pct(r.modified / 100, 1)} do preço.
      </Verdict>
      {pro && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Choques de juros">
          <table>
            <thead><tr><th>Choque</th><th className="num">Nova taxa</th><th className="num">Variação</th><th className="num">Em R$</th></tr></thead>
            <tbody>{shocks.map((s) => {
              const v = rateShock(years, rate / 100, s / 100, c);
              return <tr key={s}><td>{s > 0 ? "+" : ""}{num(s, 2)} p.p.</td><td className="num">{pct(rate / 100 + s / 100)}</td>
                <td className={`num ${v.exact >= 0 ? "up" : "down"}`}>{pct(v.exact)}</td><td className="num">{R$(amount * v.exact)}</td></tr>;
            })}</tbody>
          </table>
        </div>
      )}
    </Tool>
  );
}

// ───────────────────────── 7. Métricas de desempenho ─────────────────────────

const SAMPLE = "2,3 -0,4 2,9 1,4 -2,6 4,8 1,6 1,2 -1,3 3,3 1,8 0,2 3,6 -1,7 1,1 2,4 -3,9 5,6 1,3 1,7 -0,3 2,7 0,9 2,1";

export function PerformanceTool({ cdi }: Rates) {
  const pro = useMode() === "pro";
  const [text, setText] = useState(SAMPLE);
  const [rf, setRf] = useState(+(cdi * 100).toFixed(2));
  const rets = useMemo(() => parseReturns(text), [text]);
  const p = useMemo(() => performance(rets, rf / 100), [rets, rf]);

  return (
    <Tool id="desempenho" title="Raio-X de desempenho" tag="Risco e retorno"
      intro={pro ? "Retorno anualizado, volatilidade, Sharpe e Sortino contra o CDI, drawdown máximo, Calmar, VaR e CVaR 95%, assimetria e curtose." : "Cole os retornos mensais de um fundo, ação ou da sua carteira e veja, em linguagem simples, quanto rendeu e quanto oscilou."}
      foot="Retornos mensais em %, separados por espaço ou ponto e vírgula (vírgula como decimal). Retorno passado não garante retorno futuro.">
      <div className="tf">
        <label htmlFor="perf-in">Retornos mensais (%)</label>
        <textarea id="perf-in" className="tool-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        <small className="dim">{rets.length} meses lidos · exemplo fictício já preenchido</small>
      </div>
      {pro && <div className="tool-grid"><Field label="Taxa livre de risco (CDI)" suffix="% a.a." value={rf} onChange={setRf} step={0.25} /></div>}
      {!p ? <Verdict tone="warn">Informe pelo menos 2 meses de retorno.</Verdict> : <>
        <div className="tool-out">
          <Out label="Rendeu no período" big tone={p.cumulative >= p.rfCumulative ? "up" : p.cumulative < 0 ? "down" : ""} hint={`CDI no mesmo período: ${pct(p.rfCumulative, 1)}`}><Num value={p.cumulative} fmt={(v) => pct(v, 1)} /></Out>
          <Out label="Por ano, em média" big><Num value={p.annual} fmt={(v) => pct(v, 1)} /></Out>
          <Out label={pro ? "Volatilidade anualizada" : "Quanto oscila"} hint={pro ? <Formula>σ mensal × √12</Formula> : "quanto maior, mais sobe e desce"}><Num value={p.vol} fmt={(v) => pct(v, 1)} /></Out>
          <Out label={pro ? "Drawdown máximo" : "Maior queda do topo"} tone="down"><Num value={p.maxDD} fmt={(v) => pct(v, 1)} /></Out>
          {!pro && <Out label="Meses positivos">{pct(p.positive, 0)}</Out>}
          {pro && <>
            <Out label="Sharpe" hint={<Formula>(r − CDI) ÷ σ × √12</Formula>} tone={p.sharpe > 0 ? "up" : "down"}>{num(p.sharpe, 2)}</Out>
            <Out label="Sortino" hint="só penaliza a volatilidade negativa">{num(p.sortino, 2)}</Out>
            <Out label="Calmar" hint="retorno anual ÷ drawdown">{num(p.calmar, 2)}</Out>
            <Out label="VaR 95% mensal" hint={`paramétrico ${pct(p.varParam, 1)}`}>{pct(p.varHist, 1)}</Out>
            <Out label="CVaR 95% (perda média nos 5% piores)">{pct(p.cvar, 1)}</Out>
            <Out label="Assimetria · curtose excesso">{num(p.skew, 2)} · {num(p.kurt, 2)}</Out>
            <Out label="Melhor · pior mês">{pct(p.best, 1)} · {pct(p.worst, 1)}</Out>
            <Out label="Meses positivos">{pct(p.positive, 0)}</Out>
          </>}
        </div>
        <Verdict tone={p.cumulative > p.rfCumulative ? "good" : "warn"}>
          {p.cumulative > p.rfCumulative ? `Rendeu mais que o CDI no período (${pct(p.cumulative, 1)} contra ${pct(p.rfCumulative, 1)}),` : `Rendeu menos que o CDI no período (${pct(p.cumulative, 1)} contra ${pct(p.rfCumulative, 1)}),`}
          {` mas chegou a cair ${pct(-p.maxDD, 1)} do ponto mais alto. ${p.sharpe > 0.5 ? "O retorno compensou bem o risco." : p.sharpe > 0 ? "O retorno extra foi pequeno para o risco." : "O risco não foi recompensado."}`}
        </Verdict>
        <LineChart label="Patrimônio acumulado (base 100)" fmtY={(v) => num(v * 100, 0)}
          series={[{ name: "Carteira", cls: "tc-a", data: p.curve }, ...(pro ? [{ name: "CDI", cls: "tc-b", data: p.curve.map((_, k) => Math.pow(1 + toMonthly(rf / 100), k)) }] : [])]} />
        {pro && <>
          <p className="tool-key"><i className="tc-a" />Carteira <i className="tc-b" />CDI</p>
          <LineChart label="Drawdown: distância do topo" height={110} fmtY={(v) => pct(v, 0)} zero series={[{ name: "Drawdown", cls: "tc-dd", data: p.ddCurve }]} />
        </>}
      </>}
    </Tool>
  );
}
