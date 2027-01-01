"use client";

import { useMemo, useState } from "react";
import { breakEvenCdiPct, redeemGross, redeemNet, toLots, type RedeemOrder, type TaxMode } from "@/lib/rf-lots";
import { addMonthsYmd, todaySP } from "@/lib/calendar";
import { IR5, IR5_LEI } from "@/lib/ir-isentos";
import { Field, Formula, Out, R$, Seg, Tool, Verdict, num, pct, useMode } from "./kit";

const dmy = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
type Product = "cdb" | "lci26" | "lci27";
const TAX: Record<Product, TaxMode> = { cdb: { regime: "regressivo" }, lci26: { regime: "isento" }, lci27: { regime: "fixo", rate: IR5 } };
const LABEL: Record<Product, string> = { cdb: "CDB", lci26: "LCI/LCA até 2026", lci27: "LCI/LCA de 2027 em diante" };

/** Resgate parcial de uma aplicação com vários aportes: IR e IOF por lote, ordem FIFO ou proporcional. */
export function RedeemTool({ cdi }: { cdi: number }) {
  const pro = useMode() === "pro";
  const today = todaySP();
  const [lots, setLots] = useState(() => [
    { date: addMonthsYmd(today, -20), principal: 10000 },
    { date: addMonthsYmd(today, -9), principal: 5000 },
    { date: addMonthsYmd(today, -3), principal: 3000 },
  ]);
  const [at, setAt] = useState(today);
  const [product, setProduct] = useState<Product>("cdb");
  const [pctCdi, setPct] = useState(105);
  const [cdiIn, setCdi] = useState(+(cdi * 100).toFixed(2));
  const [mode, setMode] = useState<"liquido" | "bruto">("liquido");
  const [amount, setAmount] = useState(8000);
  const [order, setOrder] = useState<RedeemOrder>("fifo");
  const [lciPct, setLciPct] = useState(90);
  const [custo, setCusto] = useState(0);

  const valid = lots.filter((l) => l.principal > 0 && l.date && l.date <= at);
  const future = lots.some((l) => l.date > at);
  const m = { cdi: cdiIn / 100, pct: pctCdi / 100 };
  const tax = TAX[product];
  const r = useMemo(() => {
    const base = toLots(valid);
    const all = redeemGross(base, m, at, Infinity, { tax, order });
    const res = mode === "liquido" ? redeemNet(base, m, at, amount, { tax, order }) : { ok: true as const, ...redeemGross(base, m, at, amount, { tax, order }) };
    const left = res.remaining.reduce((s, l) => s + l.cost, 0);
    // mesma conta na outra ordem, para comparar o imposto
    const otherOrder: RedeemOrder = order === "fifo" ? "proporcional" : "fifo";
    const alt = mode === "liquido" ? redeemNet(base, m, at, amount, { tax, order: otherOrder }) : redeemGross(base, m, at, amount, { tax, order: otherOrder });
    return { all, res, left, alt };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(valid), at, pctCdi, cdiIn, product, mode, amount, order]);

  const first = valid.length ? valid.reduce((a, b) => (a.date <= b.date ? a : b)) : null;
  const be = useMemo(() => first && first.date < at ? breakEvenCdiPct({
    principal: first.principal, start: first.date, end: at, cdi: cdiIn / 100,
    ref: { pct: lciPct / 100, tax: { regime: "isento" }, iof: false },
    other: { tax: { regime: "regressivo" }, annualCost: custo / 100 },
  }) : null, [first?.date, first?.principal, at, cdiIn, lciPct, custo]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLot = (i: number, k: "date" | "principal", v: string | number) => setLots((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const { res } = r;

  return (
    <Tool id="resgate" title="Resgate parcial com vários aportes" tag="Renda fixa"
      intro={pro
        ? "Cada aporte é um lote com custo e prazo próprios. IR e IOF incidem só sobre o rendimento da parte resgatada de cada lote, pela idade dele; a parte que fica leva o custo proporcional. Inclui a taxa de empate resolvida numericamente."
        : "Quanto sai de imposto se você resgatar parte de uma aplicação que recebeu vários depósitos? Cada depósito tem o próprio prazo, então paga a própria alíquota."}
      foot={<>CDI de {num(cdiIn, 2)}% a.a. constante no período (para datas passadas, o valor real depende do CDI de cada dia) · dias úteis com feriados nacionais · IR regressivo e IOF por dias corridos de cada lote · {product === "lci27" ? `IR de 5% (${IR5_LEI})` : product === "lci26" ? "LCI/LCA de pessoa física emitida e integralizada até 31/12/2026: isenta" : "CDB: IOF até 29 dias"} · confira no contrato a ordem de resgate do emissor</>}>
      <div className="dd-fields">
        {lots.map((l, i) => (
          <div key={i} className="rd-lot">
            <label><span>Aporte {i + 1} em</span><input type="date" value={l.date} max={at} onChange={(e) => e.target.value && setLot(i, "date", e.target.value)} /></label>
            <label><span>Valor do aporte {i + 1} (R$)</span><input type="number" inputMode="decimal" min={0} step={500} value={l.principal} onChange={(e) => setLot(i, "principal", Math.max(0, Number(e.target.value) || 0))} /></label>
            {lots.length > 1 && <button type="button" className="btn btn-sm" onClick={() => setLots((ls) => ls.filter((_, j) => j !== i))} aria-label={`Remover aporte ${i + 1}`}>Remover</button>}
          </div>
        ))}
        {lots.length < 8 && <button type="button" className="btn btn-sm" onClick={() => setLots((ls) => [...ls, { date: at, principal: 1000 }])}>Adicionar aporte</button>}
      </div>
      <div className="tool-grid">
        <Seg label="Produto" value={product} onChange={setProduct} options={(Object.keys(LABEL) as Product[]).map((k) => [k, LABEL[k]])} />
        <Field label="Rende" suffix="% do CDI" value={pctCdi} onChange={setPct} step={1} />
        <div className="tf"><label htmlFor="rd-at">Data do resgate</label><div className="tf-box"><input id="rd-at" type="date" value={at} onChange={(e) => e.target.value && setAt(e.target.value)} /></div></div>
        <Seg label="Quero receber" value={mode} onChange={setMode} options={[["liquido", "Valor líquido"], ["bruto", "Valor bruto"]]} />
        <Field label={mode === "liquido" ? "Receber líquido" : "Resgatar bruto"} prefix="R$" value={amount} onChange={setAmount} step={500} />
        <Seg label="Ordem do resgate" value={order} onChange={setOrder} options={[["fifo", "Mais antigos primeiro"], ["proporcional", "Proporcional"]]} />
        {pro && <Field label="CDI ao ano" suffix="%" value={cdiIn} onChange={setCdi} step={0.25} />}
      </div>
      {future && <p className="tool-note">Aportes com data depois do resgate ficam de fora da conta.</p>}
      <div className="tool-out">
        <Out label="Saldo bruto na data" hint={`aportado ${R$(valid.reduce((s, l) => s + l.principal, 0))} · líquido se resgatar tudo ${R$(r.all.net)}`}>{R$(r.all.gross)}</Out>
        <Out label="Resgate bruto" big>{R$(res.gross)}</Out>
        <Out label="Imposto do resgate" hint={`IR ${R$(res.ir)}${res.iof ? ` · IOF ${R$(res.iof)}` : ""} sobre rendimento de ${R$(res.gain)}`} tone={res.ir + res.iof > 0 ? "down" : ""}>{R$(res.ir + res.iof)}</Out>
        <Out label="Você recebe" big tone="up">{R$(res.net)}</Out>
        <Out label="Fica aplicado (custo)" hint="principal que continua rendendo, com a data de cada aporte">{R$(r.left)}</Out>
      </div>
      {!res.ok && <Verdict tone="warn">O saldo líquido disponível é {R$("available" in res ? res.available : r.all.net)}; o pedido passa disso. A conta mostra o resgate total.</Verdict>}
      {res.ok && res.rows.length > 0 && (
        <Verdict tone="info">
          {order === "fifo" ? "Saindo primeiro dos aportes mais antigos" : "Saindo um pouco de cada aporte"}, o imposto fica em {pct(res.gain > 0 ? (res.ir + res.iof) / res.gain : 0, 1)} do rendimento resgatado.
          {(() => {
            const d = (r.alt.ir + r.alt.iof) - (res.ir + res.iof);
            if (Math.abs(d) < 0.01) return " A outra ordem dá o mesmo imposto.";
            return d > 0 ? ` A ordem ${order === "fifo" ? "proporcional" : "dos mais antigos primeiro"} pagaria ${R$(d)} a mais.` : ` A ordem ${order === "fifo" ? "proporcional" : "dos mais antigos primeiro"} pagaria ${R$(-d)} a menos${mode === "liquido" ? " para o mesmo líquido" : ""}: aportes antigos têm alíquota menor, mas cada real deles carrega mais rendimento. Quem escolhe a ordem é o emissor; confira o contrato.`;
          })()}
        </Verdict>
      )}
      {res.rows.length > 0 && (
        <div className="table-wrap dd-table" tabIndex={0} role="region" aria-label="Resgate lote a lote">
          <table>
            <thead><tr><th>Aporte</th><th className="num">Dias</th><th className="num">Sai bruto</th><th className="num">Custo que sai</th><th className="num">Rendimento</th>{res.iof > 0 && <th className="num">IOF</th>}<th className="num">IR</th><th className="num">Líquido</th></tr></thead>
            <tbody>
              {res.rows.map((x) => (
                <tr key={x.date + x.costOut}>
                  <td>{dmy(x.date)}</td><td className="num">{x.dc}</td><td className="num">{R$(x.grossOut)}</td><td className="num">{R$(x.costOut)}</td>
                  <td className="num">{R$(x.gain)}</td>{res.iof > 0 && <td className="num">{R$(x.iof)}</td>}<td className="num">{R$(x.ir)} <small className="dim">({pct(x.irRate, 1)})</small></td><td className="num">{R$(x.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pro && first && (
        <details className="tool-more" open>
          <summary>Taxa de empate: CDB × LCI isenta, com custo anual</summary>
          <div className="tool-grid">
            <Field label="LCI isenta paga" suffix="% do CDI" value={lciPct} onChange={setLciPct} step={1} />
            <Field label="Custo anual do CDB" suffix="% a.a." value={custo} onChange={setCusto} step={0.1} help="ex.: custódia ou taxa de plataforma" />
          </div>
          <p className="dim">
            Aporte de {R$(first.principal)} em {dmy(first.date)} até {dmy(at)}:{" "}
            {!be ? "escolha uma data de resgate depois do aporte."
              : be.status === "unica" ? <>um CDB precisa pagar <strong>{num(be.value * 100, 2)}% do CDI</strong> para empatar no líquido (bisseção, {be.iterations} iterações, resíduo {R$(Math.abs(be.residual))}).</>
              : be.note}
          </p>
          <Formula>acha x tal que líquido_CDB(x% CDI, IR, IOF, custo) = líquido_LCI(na mesma data) · datas e dias úteis reais</Formula>
        </details>
      )}
    </Tool>
  );
}
