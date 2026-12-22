"use client";

import { useMemo, useState } from "react";
import { addMonthsYmd, todaySP } from "@/lib/calendar";
import { BUCKETS, RV_EXEMPT_SALES, rvTax, type Bucket, type RVMonth } from "@/lib/rv-tax";
import { Field, Out, R$, Tool, Verdict, useMode } from "./kit";

const dmy = (s: string) => s.split("-").reverse().join("/");
const mes = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" }).replace(". de ", "/").replace(" de ", "/");
const NOME: Record<Bucket, string> = { comum: "operações comuns", daytrade: "day trade", fii: "FII e Fiagro" };
type Row = { month: string } & Record<Key, string>;
type Key = "stockSales" | "stocks" | "others" | "daytrade" | "fii";
const COLS: Array<[Key, string, string]> = [
  ["stockSales", "Total vendido em ações", "soma das vendas, não o lucro"], ["stocks", "Lucro ou prejuízo em ações", "prejuízo com sinal de menos"],
  ["fii", "Lucro ou prejuízo em FIIs", ""], ["others", "ETFs, BDRs e opções", "sem isenção"], ["daytrade", "Day trade", ""],
];
const SIMPLE: Key[] = ["stockSales", "stocks", "fii"];
/** "−1.234,56" → −1234.56; vazio ou incompleto → 0. */
const parse = (t: string) => { const n = Number(t.replace(/[−–]/g, "-").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };

/** IR de ações e FIIs mês a mês, com compensação de prejuízos. */
export function StockTaxTool() {
  const pro = useMode() === "pro";
  const [rows, setRows] = useState<Row[]>(() => {
    const base = `${todaySP().slice(0, 7)}-01`;
    const mk = (n: number, o: Partial<Row>): Row => ({ month: addMonthsYmd(base, n).slice(0, 7), stockSales: "", stocks: "", others: "", daytrade: "", fii: "", ...o });
    return [mk(-3, { stockSales: "35.000", stocks: "-4.000" }), mk(-2, { stockSales: "15.000", stocks: "2.000", fii: "-500" }), mk(-1, { stockSales: "48.000", stocks: "6.000", fii: "1.200" })];
  });
  const [ini, setIni] = useState<Record<Bucket, number>>({ comum: 0, daytrade: 0, fii: 0 });
  const cols = COLS.filter(([k]) => pro || SIMPLE.includes(k) || rows.some((r) => parse(r[k]) !== 0));
  const r = useMemo(() => rvTax(rows.map((x): RVMonth => ({ month: x.month, stockSales: Math.max(0, parse(x.stockSales)), stocks: parse(x.stocks), others: parse(x.others), daytrade: parse(x.daytrade), fii: parse(x.fii) })), ini), [rows, ini]);
  const semVenda = rows.filter((x) => parse(x.stocks) !== 0 && parse(x.stockSales) <= 0);
  const guardado = BUCKETS.filter((b) => r.losses[b] > 0);
  const add = (n: 1 | -1) => setRows((rs) => {
    const m = addMonthsYmd(`${n > 0 ? rs[rs.length - 1].month : rs[0].month}-01`, n).slice(0, 7);
    const row: Row = { month: m, stockSales: "", stocks: "", others: "", daytrade: "", fii: "" };
    return n > 0 ? [...rs, row] : [row, ...rs];
  });

  return (
    <Tool id="ir-bolsa" title="IR de ações e FIIs" tag="Imposto"
      intro={pro
        ? "Apuração mensal com três gavetas de prejuízo (comum, day trade, FII/Fiagro), isenção por volume vendido em ações, prejuízo de anos anteriores e DARF mínimo."
        : "Vendeu ações ou FIIs? Informe o resultado de cada mês e veja quanto pagar, já descontando os prejuízos que você teve antes."}
      foot={<>Pessoa física, mercado brasileiro · 15% em operações comuns, 20% em day trade e em FIIs · o IR que a corretora já reteve pode ser abatido e não está na conta · regras conferidas em fontes públicas, sem leitura do texto oficial; confirme com um contador antes de pagar</>}>
      <p className="tool-note">Os valores abaixo são um exemplo. Troque pelos seus: nada é enviado nem salvo.</p>
      <div className="rv-months">
        {rows.map((x, i) => (
          <fieldset key={x.month} className="rv-month">
            <legend>{mes(x.month)}</legend>
            {cols.map(([k, l, h]) => (
              <label key={k}><span>{l} (R$)</span>
                <input inputMode="text" placeholder="0" value={x[k]} onChange={(e) => { const v = e.target.value.replace(/[^\d.,−–-]/g, ""); setRows((rs) => rs.map((q, j) => (j === i ? { ...q, [k]: v } : q))); }} />
                {h && <small className="dim">{h}</small>}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className="rv-actions">
        {rows.length < 12 && <button type="button" className="btn btn-sm" onClick={() => add(-1)}>Adicionar mês antes</button>}
        {rows.length < 12 && <button type="button" className="btn btn-sm" onClick={() => add(1)}>Adicionar mês depois</button>}
        {rows.length > 1 && <button type="button" className="btn btn-sm" onClick={() => setRows((rs) => rs.slice(0, -1))}>Remover {mes(rows[rows.length - 1].month)}</button>}
      </div>
      {pro && (
        <div className="tool-grid">
          {BUCKETS.map((b) => <Field key={b} label={`Prejuízo anterior: ${NOME[b]}`} prefix="R$" value={ini[b]} onChange={(v) => setIni((s) => ({ ...s, [b]: v }))} step={100} />)}
        </div>
      )}
      <div className="tool-out">
        <Out label="IR do período" big>{R$(r.totalTax)}</Out>
        <Out label="Economia com prejuízos" big tone={r.totalSaved > 0 ? "up" : ""} hint="imposto que os prejuízos evitaram">{R$(r.totalSaved)}</Out>
        <Out label="Lucro isento em ações" hint={`meses com vendas de até ${R$(RV_EXEMPT_SALES)}`}>{R$(r.totalExempt)}</Out>
        <Out label="Prejuízo que sobra" hint={guardado.length ? guardado.map((b) => `${NOME[b]}: ${R$(r.losses[b])}`).join(" · ") : "nada a compensar nos próximos meses"}>{R$(BUCKETS.reduce((s, b) => s + r.losses[b], 0))}</Out>
      </div>
      {semVenda.length > 0 && <Verdict tone="warn">Informe o total vendido em ações em {semVenda.map((x) => mes(x.month)).join(", ")}. Sem ele, o lucro do mês aparece como isento.</Verdict>}
      <Verdict tone="info">
        {r.rows.some((x) => x.darf > 0)
          ? <>Pague {r.rows.filter((x) => x.darf > 0).map((x, i) => <span key={x.month}>{i > 0 && "; "}<strong>{R$(x.darf)}</strong> até {dmy(x.dueDate)} (resultado de {mes(x.month)})</span>)}, em DARF com código 6015.</>
          : "Nenhum DARF a pagar com esses números."}
        {r.pending > 0 && ` Há ${R$(r.pending)} abaixo do mínimo de R$ 10,00: soma no próximo mês com imposto.`}
        {guardado.length > 0 && " Declare o prejuízo que sobra na declaração anual para poder usá-lo depois."}
      </Verdict>
      <div className="table-wrap dd-table" tabIndex={0} role="region" aria-label="Apuração mês a mês">
        <table>
          <thead><tr><th>Mês</th><th className="num">Lucro isento</th><th className="num">Prejuízo usado</th><th className="num">Lucro tributado</th><th className="num">IR</th><th className="num">DARF</th><th>Vence em</th><th className="num">Prejuízo guardado</th></tr></thead>
          <tbody>
            {r.rows.map((x) => {
              const t = (o: Record<Bucket, number>) => BUCKETS.reduce((s, b) => s + o[b], 0);
              return <tr key={x.month}><td>{mes(x.month)}</td><td className="num">{R$(x.exempt)}</td><td className="num">{R$(t(x.used))}</td><td className="num">{R$(t(x.base))}</td><td className="num">{R$(x.due)}</td><td className="num">{x.darf ? R$(x.darf) : "—"}</td><td>{x.darf ? dmy(x.dueDate) : "—"}</td><td className="num">{R$(t(x.losses))}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </Tool>
  );
}
