"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cashVsInstallments, pricePmt } from "@/lib/tools";
import { Num, R$, R$0, num, parseBR, pct, useMode } from "./kit";
import { useMoneyInput } from "../useMoneyInput";
import { addMonthsYmd, calendarDaysBetween, holidayName, todaySP } from "@/lib/calendar";
import { cashVsInstallmentsDated } from "@/lib/installments";
import { ir5Rate } from "@/lib/ir-isentos";

const dmy = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;

/** Modo avançado: datas reais, dias úteis, IOF/IR por resgate, entrada, cashback e tabela parcela a parcela. */
type DatedResult = ReturnType<typeof cashVsInstallmentsDated>;
type DatedProps = {
  price: number; n: number; cdiPct: number; taxFree: boolean; installment: number; r: DatedResult;
  start: string; firstDue: string; setFirstDue: (v: string) => void;
  down: number; setDown: (v: number) => void; cashback: number; setCashback: (v: number) => void;
};
function DatedPanel({ id, open, ...props }: DatedProps & { id: string; open: boolean }) {
  return (
    <details className="duel-dated" open={open || undefined}>
      <summary className="duel-infl-k" id={`${id}-dt`}>Com datas reais · dias úteis, IOF e IR por parcela</summary>
      <DatedBody {...props} />
    </details>
  );
}

function DatedBody({ price, n, cdiPct, taxFree, installment, r, start, firstDue, setFirstDue, down, setDown, cashback, setCashback }: DatedProps) {
  const downMoney = useMoneyInput({ value: down, onChange: (v) => setDown(Math.max(0, Math.min(price, v ?? 0))), min: 0, max: price, step: 50 });
  const short = taxFree && r.rows.some((x) => x.k > 0 && x.days < 180);
  return (
    <div className="dd-body">
      <div className="dd-fields">
        <label><span>Compra em</span><input type="date" value={start} readOnly aria-readonly /></label>
        <label><span>1ª parcela vence em</span><input type="date" min={start} value={firstDue} onChange={(e) => e.target.value && setFirstDue(e.target.value)} /></label>
        <label><span>Entrada no parcelado</span><span className="dl-slot"><span aria-hidden>R$</span><input aria-label="Entrada no parcelado em reais" {...downMoney} /></span></label>
        <label><span>Cashback do cartão (%)</span><input type="number" inputMode="decimal" min={0} max={20} step={0.1} value={cashback} onChange={(e) => setCashback(Math.max(0, Math.min(20, Number(e.target.value) || 0)))} /></label>
      </div>
      {down > 0 && <p className="dim dd-hint">Entrada de {R$(down)} no ato + {n}x de {R$(installment)} sobre o saldo de {R$(price - down)}.</p>}
      <ul className="dd-kpis">
        <li><span>Reservar hoje (A × B)</span><b>{R$(r.cash)} × {R$(r.pv)}</b><small>à vista com desconto × valor presente líquido de entrada e parcelas</small></li>
        <li><span>Vantagem</span><b className={r.saving >= 0 ? "up" : "down"}>{r.winner === "empate" ? "empate" : `${r.winner} · ${R$(Math.abs(r.saving))}`}</b><small>em dinheiro de hoje</small></li>
        <li><span>{r.finalSurplus >= 0 ? "Sobra" : "Falta"} na estratégia B em {dmy(r.lastDate)}</span><b className={r.finalSurplus >= 0 ? "up" : "down"}>{R$(Math.abs(r.finalSurplus))}</b><small>{r.finalSurplus >= 0 ? "líquida de IR" + (taxFree ? "" : " e IOF") + ", depois da última parcela" : "a mais do que reservar o preço à vista, já com o rendimento"}</small></li>
        <li><span>CDI de equilíbrio</span><b>{Number.isFinite(r.breakevenCdi) ? `${pct(r.breakevenCdi)} a.a.` : "—"}</b><small>{Number.isFinite(r.breakevenCdi) ? `acima disso, parcelar vale mais (a ${num(cdiPct * 100, 0)}% do CDI)` : "nenhuma taxa entre 0% e 200% empata"}</small></li>
      </ul>
      <div className="table-wrap dd-table" tabIndex={0} role="region" aria-label="Tabela parcela a parcela da estratégia B">
        <table>
          <thead><tr><th>Pagamento</th><th>Vence</th><th>Pago em</th><th className="num">Dias / DU</th><th className="num">Valor</th><th className="num">Reservar hoje</th><th className="num">Rend. bruto</th><th className="num">IOF</th><th className="num">IR</th><th className="num">Saldo B depois</th></tr></thead>
          <tbody>
            {r.rows.map((x) => (
              <tr key={x.k}>
                <td>{x.label}</td>
                <td>{dmy(x.due)}</td>
                <td title={x.paid !== x.due ? `${dmy(x.due)} não é dia útil${holidayName(x.due) ? ` (${holidayName(x.due)})` : ""}: pago no próximo dia útil` : undefined}>{dmy(x.paid)}{x.paid !== x.due ? " *" : ""}</td>
                <td className="num">{x.days} / {x.du}</td>
                <td className="num">{R$(x.payment)}</td>
                <td className="num">{R$(x.reserve)}</td>
                <td className="num">{R$(x.gross)}</td>
                <td className="num">{R$(x.iof)}</td>
                <td className="num">{R$(x.ir)}</td>
                <td className="num">{R$(x.balanceAfter)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="dim">
        Estratégia A: paga {R$(r.cash)} hoje. Estratégia B: paga a entrada, aplica o necessário a {num(cdiPct * 100, 0)}% do CDI e resgata cada parcela no dia do pagamento.
        {" "}Rendimento por dias úteis (252/ano, feriados nacionais); IR {taxFree ? `fixo de ${pct(ir5Rate())}` : "regressivo"} pelos dias corridos de cada resgate{taxFree ? "" : "; IOF regressivo nos resgates com menos de 30 dias"}.
        {" "}* vencimento em fim de semana ou feriado, pago no próximo dia útil. O veredito acima usa esta mesma conta, com as datas do calendário.{cashback > 0 ? ` Cashback de ${R$(r.cashback)} abatido da 1ª parcela.` : ""}
        {short ? " Atenção: LCI/LCA têm carência mínima (CMN); as parcelas antes de 6 meses podem não ser resgatáveis a tempo." : ""}
      </p>
    </div>
  );
}

/** Valor em reais dentro da frase, formatado como moeda já na digitação. */
function MoneySlot({ label, value, onChange, min = 0, max = Infinity, step = 1 }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number;
}) {
  const money = useMoneyInput({ value, onChange: (v) => onChange(v ?? min), min, max, step });
  return (
    <span className="dl-slot">
      <span aria-hidden>R$</span>
      <input aria-label={label} {...money} style={{ width: `${Math.max(2, money.value.length) + 0.6}ch` }} />
    </span>
  );
}

/** Número editável dentro da frase (largura acompanha o texto). */
function Slot(props: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; prefix?: string; suffix?: string;
}) {
  return props.prefix === "R$" ? <MoneySlot {...props} /> : <NumSlot {...props} />;
}

function NumSlot({ label, value, onChange, min = 0, max = Infinity, step = 1, prefix, suffix }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; prefix?: string; suffix?: string;
}) {
  const [text, setText] = useState(num(value, value % 1 ? 2 : 0).replace(/,00$/, ""));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) { last.current = value; setText(String(value).replace(".", ",")); }
  }, [value]);
  const commit = (v: number) => { const c = Math.min(max, Math.max(min, v)); last.current = c; onChange(c); };
  return (
    <span className="dl-slot">
      {prefix && <span aria-hidden>{prefix}</span>}
      <input aria-label={label} inputMode="decimal" value={text} style={{ width: `${Math.max(2, text.length) + 0.6}ch` }}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d,.]/g, "");
          setText(raw);
          const n = parseBR(raw);
          if (raw.trim() !== "" && Number.isFinite(n)) commit(n);
        }}
        onBlur={() => setText(String(+last.current.toFixed(4)).replace(".", ","))}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          commit(+(last.current + (e.key === "ArrowUp" ? step : -step)).toFixed(4));
          setText(String(Math.min(max, Math.max(min, +(last.current).toFixed(4)))).replace(".", ","));
        }} />
      {suffix && <span aria-hidden>{suffix}</span>}
    </span>
  );
}

function Pick<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: Array<[T, string]> }) {
  return (
    <span className="dl-pick">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </span>
  );
}

/** Posição em % numa régua [lo, hi], com a etiqueta presa nas bordas. */
const place = (v: number, lo: number, hi: number) => {
  const x = ((v - lo) / (hi - lo)) * 100;
  return { left: `${x}%`, ["--ax" as string]: x < 30 ? "-8px" : x > 70 ? "calc(-100% + 8px)" : "-50%" };
};

/**
 * Duelo à vista × parcelado com o dinheiro rendendo.
 * `cdi` em decimal (0,1 = 10%); `cdiLive` diz se veio do Banco Central agora ou é valor de referência.
 */
export function CashVsInstallmentsTool({ cdi, ipca, cdiLive, cdiDate, id = "avista-parcelado" }: { cdi: number; ipca: number; cdiLive: boolean; cdiDate?: string; id?: string }) {
  const pro = useMode() === "pro";
  const [price, setPrice] = useState(3000);
  const [discount, setDiscount] = useState(5);
  const [n, setN] = useState(10);
  const [kind, setKind] = useState<"sem" | "com">("sem");
  const [rate, setRate] = useState(1.99);
  const [first, setFirst] = useState<"30" | "ato">("30");
  const [where, setWhere] = useState<"cdb" | "lci">("cdb");
  const [cdiPct, setCdiPct] = useState(100);
  const [cdiIn, setCdiIn] = useState(+(cdi * 100).toFixed(2));
  const [ipcaIn, setIpcaIn] = useState(+(ipca * 100).toFixed(2));

  const nn = Math.max(1, Math.round(n));
  const installment = kind === "sem" ? price / nn : pricePmt(price, rate / 100, nn);
  const r = useMemo(
    () => cashVsInstallments({ price, discount: discount / 100, n: nn, installment, firstNow: first === "ato", cdi: cdiIn / 100, cdiPct: cdiPct / 100, taxFree: where === "lci", ipca: ipcaIn / 100 }),
    [price, discount, nn, installment, first, cdiIn, cdiPct, where, ipcaIn],
  );
  if (Math.abs(r.implied) < 5e-6) r.implied = 0;

  // Datas reais: o veredito, a régua e a tabela usam a mesma conta (dias úteis, IR/IOF por resgate),
  // para o resumo e o detalhe nunca mostrarem vantagens diferentes para a mesma compra.
  const [start] = useState(() => todaySP());
  const [firstDue, setFirstDue] = useState(() => addMonthsYmd(start, 1));
  useEffect(() => setFirstDue(first === "ato" ? start : addMonthsYmd(start, 1)), [first, start]);
  const [down, setDown] = useState(0);
  const [cashback, setCashback] = useState(0);
  const dInstallment = kind === "sem" ? Math.max(0, price - down) / nn : pricePmt(Math.max(0, price - down), rate / 100, nn);
  const d = useMemo(() => cashVsInstallmentsDated({
    start, price, discount: discount / 100, down, n: nn, installment: dInstallment, firstDue: firstDue < start ? start : firstDue, cashback: cashback / 100,
    cdi: cdiIn / 100, cdiPct: cdiPct / 100, irFixed: where === "lci" ? ir5Rate() : undefined, iof: where !== "lci",
  }), [start, price, discount, down, nn, dInstallment, firstDue, cashback, cdiIn, cdiPct, where]);
  const parcRows = d.rows.filter((x) => x.k > 0);
  const years = Math.max(0, calendarDaysBetween(start, d.lastDate)) / 365;
  const futureSavingReal = d.finalSurplus / Math.pow(1 + ipcaIn / 100, years);
  const pvInflation = d.rows.reduce((s, x) => s + x.payment / Math.pow(1 + ipcaIn / 100, Math.max(0, calendarDaysBetween(start, x.paid)) / 365), 0);
  const paidTotal = d.rows.reduce((s, x) => s + x.payment, 0);
  const ladderEarn = d.total - d.pv;
  const savingPct = d.cash > 0 ? d.saving / d.cash : NaN;
  const ok = price > 0 && Number.isFinite(installment) && Number.isFinite(d.pv);

  // Régua de preço: soma das parcelas → (rendimento) → custo real; à vista embaixo
  const pts = [d.cash, d.pv, d.total];
  const span = Math.max(...pts) - Math.min(...pts) || Math.max(1, d.total * 0.05);
  const lo = Math.min(...pts) - span * 0.12, hi = Math.max(...pts) + span * 0.12;
  const parcWins = d.winner === "parcelado", tie = d.winner === "empate";
  const maxEarn = Math.max(...parcRows.map((x) => x.net), 0.01);
  const lastRow = parcRows.at(-1);
  const sig = `${price}|${discount}|${nn}|${kind}|${rate}|${first}|${where}|${cdiPct}|${cdiIn}|${ipcaIn}|${down}|${cashback}|${firstDue}`;

  return (
    <section id={id} className="card tool duel" aria-labelledby={`${id}-t`} data-mode={pro ? "pro" : "simple"}>
      <header className="duel-head">
        <span className="duel-kicker">DUELO · COMPRA INTELIGENTE</span>
        <h3 id={`${id}-t`}>À vista ou parcelado?</h3>
        <a className="tool-how" href="/metodologia#avista-parcelado" title="Fórmula, premissas e fontes desta ferramenta">Como calculamos?</a>
      </header>

      <p className="duel-sentence">
        Vou comprar algo de <Slot label="Preço anunciado" prefix="R$" value={price} onChange={setPrice} step={100} max={10_000_000} />.
        {" "}À vista sai com <Slot label="Desconto à vista em %" value={discount} onChange={setDiscount} max={90} suffix="%" /> de desconto.
        {" "}Parcelado em <Slot label="Número de parcelas" value={n} onChange={(v) => setN(Math.max(1, Math.min(48, Math.round(v))))} min={1} max={48} suffix="x" />
        {" "}<Pick label="Tipo de parcelamento" value={kind} onChange={setKind} options={[["sem", "sem juros"], ["com", "com juros"]]} />
        {kind === "com" && <> de <Slot label="Juros da loja em % ao mês" value={rate} onChange={setRate} step={0.1} max={20} suffix="% a.m." /></>},
        {" "}com a 1ª parcela <Pick label="Vencimento da 1ª parcela" value={first} onChange={setFirst} options={[["30", "em 30 dias"], ["ato", "no ato"]]} />.
        {" "}Enquanto isso, o dinheiro fica em <Pick label="Onde o dinheiro fica aplicado" value={where} onChange={setWhere} options={[["cdb", "CDB ou Tesouro"], ["lci", "LCI ou LCA"]]} />
        {" "}rendendo <Slot label="Rendimento em % do CDI" value={cdiPct} onChange={setCdiPct} step={5} max={200} suffix="% do CDI" />
        {pro && <> com CDI de <Slot label="CDI ao ano em %" value={cdiIn} onChange={setCdiIn} step={0.25} max={50} suffix="% a.a." /></>}.
        {" "}A inflação esperada é de <Slot label="Inflação ao ano em %" value={ipcaIn} onChange={setIpcaIn} step={0.25} max={50} suffix="% a.a." />.
      </p>

      {ok && (
        <>
          <div className={`duel-verdict ${tie ? "is-tie" : parcWins ? "is-parc" : "is-cash"}`} aria-live="polite">
            <span className="duel-v-k">{tie ? "EMPATE TÉCNICO" : parcWins ? "PARCELAR VENCE" : "À VISTA VENCE"}</span>
            <strong>{tie ? "≈ R$ 0" : <>+<Num value={Math.abs(d.saving)} fmt={R$} /></>}</strong>
            <span className="duel-v-s">{tie ? "as duas opções custam o mesmo" : `de vantagem em dinheiro de hoje · ${pct(Math.abs(savingPct))} do preço à vista`}</span>
          </div>

          <figure className="duel-ladder" key={sig}>
            <figcaption className="sr-only">
              Soma {down > 0 ? "da entrada e " : ""}das parcelas {R$(d.total)}; menos {R$(ladderEarn)} de rendimento{d.cashback > 0 ? " e cashback" : ""}, o custo real do parcelado é {R$(d.pv)}; à vista custa {R$(d.cash)}.
            </figcaption>
            <div className="dl-zone" aria-hidden>
              <span className="dl-lab dl-top" style={place(d.total, lo, hi)}><small>soma das parcelas</small>{R$0(d.total)}</span>
              <span className="dl-lab dl-mid is-parc" style={place(d.pv, lo, hi)}><small>parcelado − {R$0(ladderEarn)} de rendimento{d.cashback > 0 ? " e cashback" : ""}</small>{R$0(d.pv)}</span>
              <div className="dl-track">
                <span className="dl-earn" style={{ left: `${((Math.min(d.pv, d.total) - lo) / (hi - lo)) * 100}%`, width: `${(Math.abs(d.total - d.pv) / (hi - lo)) * 100}%` }}>
                </span>
                <span className={`dl-gap ${parcWins ? "is-parc" : "is-cash"}`} style={{ left: `${((Math.min(d.pv, d.cash) - lo) / (hi - lo)) * 100}%`, width: `${(Math.abs(d.pv - d.cash) / (hi - lo)) * 100}%` }} />
                <i className="dl-dot is-total" style={{ left: place(d.total, lo, hi).left }} />
                <i className="dl-dot is-parc" style={{ left: place(d.pv, lo, hi).left }} />
                <i className="dl-dot is-cash" style={{ left: place(d.cash, lo, hi).left }} />
              </div>
              <span className="dl-lab dl-bot is-cash" style={place(d.cash, lo, hi)}>{R$0(d.cash)}<small>à vista{discount ? ` com ${num(discount, discount % 1 ? 1 : 0)}% off` : ""}</small></span>
            </div>
          </figure>

          <div className="duel-steps">
            <div className="ds-head">
              <span>Cashback do rendimento em cada parcela</span>
              <b><Num value={parcRows.reduce((s, x) => s + x.net, 0)} fmt={R$} /> no total</b>
            </div>
            <div className="ds-bars" key={sig} role="img"
              aria-label={`O rendimento paga ${R$(parcRows[0]?.net ?? 0)} da primeira parcela e ${R$(lastRow?.net ?? 0)} da última, ${R$(parcRows.reduce((s, x) => s + x.net, 0))} no total.`}>
              {parcRows.map((x, i) => (
                <span key={x.k} style={{ ["--h" as string]: `${(Math.max(0, x.net) / maxEarn) * 100}%`, ["--i" as string]: i }} title={`${x.k}ª parcela (paga em ${dmy(x.paid)}): ${R$(x.net)} pagos pelo rendimento`}>
                  <i />
                </span>
              ))}
            </div>
            <div className="ds-foot" aria-hidden><span>1ª</span><span>{nn}ª parcela</span></div>
            {lastRow && lastRow.net > 0 && (
              <p className="ds-note">Na {lastRow.k}ª parcela, <strong>{R$(lastRow.net)}</strong> dos {R$(lastRow.payment)} saem do rendimento, não do seu bolso.</p>
            )}
          </div>

          <p className="duel-why">
            {tie ? "Dá praticamente no mesmo: escolha pelo que for mais confortável para o seu caixa."
              : parcWins ? <>Reservando {R$(d.cash)} hoje e pagando as parcelas com esse dinheiro aplicado, ainda sobram <strong>{R$(Math.max(0, d.finalSurplus))}</strong> em {dmy(d.lastDate)}. Só vale se o dinheiro ficar guardado até a última parcela.</>
                : <>O desconto {kind === "com" ? "e os juros da loja pesam" : "pesa"} mais que o rendimento: parcelar equivale a pagar <strong>{pct(r.implied)} ao mês</strong>, e a aplicação rende {pct(r.netMonthly)} ao mês líquido.</>}
            {where === "lci" && " LCI e LCA novas têm prazo mínimo de 6 meses (CMN, desde ago/2025): só funcionam se o dinheiro puder ficar parado nesse prazo. As emitidas ou integralizadas a partir de 1º/01/2027 pagam 5% de IR (Lei 15.588/2026), e a conta já considera isso pela data de hoje."}
          </p>

          <div className="duel-infl" aria-label="Efeito da inflação">
            <span className="duel-infl-k">E a inflação?</span>
            <ul>
              <li><span>Parcelas em dinheiro de hoje</span><b>{R$(pvInflation)}</b><small>a soma de {R$(paidTotal)} perde {R$(Math.max(0, paidTotal - pvInflation))} de poder de compra até a última parcela, com IPCA de {pct(ipcaIn / 100)} a.a.</small></li>
              <li><span>Sua aplicação acima da inflação</span><b className={r.realMonthly >= 0 ? "up" : "down"}>{pct(r.realMonthly)} a.m.</b><small>rendimento líquido de {pct(r.netMonthly)} a.m. descontado o IPCA de {pct(r.ipcaMonthly)} a.m.</small></li>
              {parcWins && <li><span>Sobra no fim, em dinheiro de hoje</span><b>{R$(Math.max(0, futureSavingReal))}</b><small>os {R$(Math.max(0, d.finalSurplus))} da última parcela, corrigidos pela inflação</small></li>}
            </ul>
            <p className="dim">O veredito já considera a inflação: compara as parcelas com a taxa da aplicação, que é nominal e inclui a inflação. Por isso ela não é descontada duas vezes.</p>
          </div>

          {pro && (
            <div className="duel-rates">
              {([["Juro embutido no parcelado", r.implied, "TIR mensal das parcelas contra o preço à vista"], ["Sua aplicação rende (líquido)", r.netMonthly, `prazo médio das parcelas · bruto ${pct(r.grossMonthly)} a.m.`]] as const).map(([l, v, h], i) => {
                const top = Math.max(Math.abs(r.implied) || 0, r.netMonthly, 1e-6);
                return (
                  <div key={l} className={`dr-row ${i ? "is-yield" : "is-cost"}`}>
                    <span>{l}</span>
                    <span className="dr-bar"><i style={{ width: `${Number.isFinite(v) ? Math.max(1, (Math.abs(v) / top) * 100) : 0}%` }} /></span>
                    <b>{Number.isFinite(v) ? `${pct(v)} a.m.` : "—"}</b>
                    <small>{h}</small>
                  </div>
                );
              })}
              <p className="dim">Valor presente das parcelas: {R$(d.pv)} = Σ parcela ÷ [1 + rendimento × (1 − IR − IOF)] até cada pagamento, por dias úteis. Os juros mensais acima usam meses médios, só para comparar taxas.</p>
            </div>
          )}
          <DatedPanel open={pro} price={price} n={nn} installment={dInstallment} r={d} cdiPct={cdiPct / 100} taxFree={where === "lci"} id={id}
            start={start} firstDue={firstDue} setFirstDue={setFirstDue} down={down} setDown={setDown} cashback={cashback} setCashback={setCashback} />
        </>
      )}

      <footer className="wg-src">
        CDI {pct(cdiIn / 100)} a.a. {cdiLive ? `(Banco Central${cdiDate ? `, ${cdiDate}` : ""})` : "(valor de referência: fonte indisponível agora)"} · inflação inicial = IPCA de 12 meses (Banco Central) ·
        {" "}IR regressivo de 22,5% a 15% sobre o rendimento de cada parcela · cálculo educativo, não é recomendação
      </footer>
    </section>
  );
}
