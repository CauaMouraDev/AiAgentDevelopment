"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cashVsInstallments, pricePmt } from "@/lib/tools";
import { Num, R$, R$0, num, parseBR, pct, useMode } from "./kit";
import { useMoneyInput } from "../useMoneyInput";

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
  const ok = price > 0 && Number.isFinite(installment) && Number.isFinite(r.pv);

  // Régua de preço: soma das parcelas → (rendimento) → custo real; à vista embaixo
  const pts = [r.cash, r.pv, r.total];
  const span = Math.max(...pts) - Math.min(...pts) || Math.max(1, r.total * 0.05);
  const lo = Math.min(...pts) - span * 0.12, hi = Math.max(...pts) + span * 0.12;
  const parcWins = r.winner === "parcelado", tie = r.winner === "empate";
  const maxEarn = Math.max(...r.rows.map((x) => x.earned), 0.01);
  const lastRow = r.rows.at(-1);
  const sig = `${price}|${discount}|${nn}|${kind}|${rate}|${first}|${where}|${cdiPct}|${cdiIn}|${ipcaIn}`;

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
            <strong>{tie ? "≈ R$ 0" : <>+<Num value={Math.abs(r.saving)} fmt={R$} /></>}</strong>
            <span className="duel-v-s">{tie ? "as duas opções custam o mesmo" : `de vantagem em dinheiro de hoje · ${pct(Math.abs(r.savingPct))} do preço à vista`}</span>
          </div>

          <figure className="duel-ladder" key={sig}>
            <figcaption className="sr-only">
              Soma das parcelas {R$(r.total)}; menos o rendimento de {R$(r.earned)}, o custo real do parcelado é {R$(r.pv)}; à vista custa {R$(r.cash)}.
            </figcaption>
            <div className="dl-zone" aria-hidden>
              <span className="dl-lab dl-top" style={place(r.total, lo, hi)}><small>soma das parcelas</small>{R$0(r.total)}</span>
              <span className="dl-lab dl-mid is-parc" style={place(r.pv, lo, hi)}><small>parcelado − {R$0(r.earned)} de rendimento</small>{R$0(r.pv)}</span>
              <div className="dl-track">
                <span className="dl-earn" style={{ left: `${((Math.min(r.pv, r.total) - lo) / (hi - lo)) * 100}%`, width: `${(Math.abs(r.total - r.pv) / (hi - lo)) * 100}%` }}>
                </span>
                <span className={`dl-gap ${parcWins ? "is-parc" : "is-cash"}`} style={{ left: `${((Math.min(r.pv, r.cash) - lo) / (hi - lo)) * 100}%`, width: `${(Math.abs(r.pv - r.cash) / (hi - lo)) * 100}%` }} />
                <i className="dl-dot is-total" style={{ left: place(r.total, lo, hi).left }} />
                <i className="dl-dot is-parc" style={{ left: place(r.pv, lo, hi).left }} />
                <i className="dl-dot is-cash" style={{ left: place(r.cash, lo, hi).left }} />
              </div>
              <span className="dl-lab dl-bot is-cash" style={place(r.cash, lo, hi)}>{R$0(r.cash)}<small>à vista{discount ? ` com ${num(discount, discount % 1 ? 1 : 0)}% off` : ""}</small></span>
            </div>
          </figure>

          <div className="duel-steps">
            <div className="ds-head">
              <span>Cashback do rendimento em cada parcela</span>
              <b><Num value={r.earned} fmt={R$} /> no total</b>
            </div>
            <div className="ds-bars" key={sig} role="img"
              aria-label={`O rendimento paga ${R$(r.rows[0]?.earned ?? 0)} da primeira parcela e ${R$(lastRow?.earned ?? 0)} da última, ${R$(r.earned)} no total.`}>
              {r.rows.map((x, i) => (
                <span key={x.k} style={{ ["--h" as string]: `${(x.earned / maxEarn) * 100}%`, ["--i" as string]: i }} title={`${x.k}ª parcela (mês ${x.month}): ${R$(x.earned)} pagos pelo rendimento`}>
                  <i />
                </span>
              ))}
            </div>
            <div className="ds-foot" aria-hidden><span>1ª</span><span>{nn}ª parcela</span></div>
            {lastRow && lastRow.earned > 0 && (
              <p className="ds-note">Na {lastRow.k}ª parcela, <strong>{R$(lastRow.earned)}</strong> dos {R$(installment)} saem do rendimento, não do seu bolso.</p>
            )}
          </div>

          <p className="duel-why">
            {tie ? "Dá praticamente no mesmo: escolha pelo que for mais confortável para o seu caixa."
              : parcWins ? <>Reservando {R$(r.cash)} hoje e pagando as parcelas com esse dinheiro aplicado, ainda sobram <strong>{R$(Math.max(0, r.futureSaving))}</strong> no fim. Só vale se o dinheiro ficar guardado até a última parcela.</>
                : <>O desconto {kind === "com" ? "e os juros da loja pesam" : "pesa"} mais que o rendimento: parcelar equivale a pagar <strong>{pct(r.implied)} ao mês</strong>, e a aplicação rende {pct(r.netMonthly)} ao mês líquido.</>}
            {where === "lci" && " LCI e LCA novas têm prazo mínimo de 6 meses (CMN, desde ago/2025): só funcionam se o dinheiro puder ficar parado nesse prazo. As emitidas a partir de 1º/01/2027 pagam 5% de IR (Lei 15.588/2026), e a conta já considera isso pela data de hoje."}
          </p>

          <div className="duel-infl" aria-label="Efeito da inflação">
            <span className="duel-infl-k">E a inflação?</span>
            <ul>
              <li><span>Parcelas em dinheiro de hoje</span><b>{R$(r.pvInflation)}</b><small>a soma de {R$(r.total)} perde {R$(Math.max(0, r.inflationRelief))} de poder de compra até a última parcela, com IPCA de {pct(ipcaIn / 100)} a.a.</small></li>
              <li><span>Sua aplicação acima da inflação</span><b className={r.realMonthly >= 0 ? "up" : "down"}>{pct(r.realMonthly)} a.m.</b><small>rendimento líquido de {pct(r.netMonthly)} a.m. descontado o IPCA de {pct(r.ipcaMonthly)} a.m.</small></li>
              {parcWins && <li><span>Sobra no fim, em dinheiro de hoje</span><b>{R$(Math.max(0, r.futureSavingReal))}</b><small>os {R$(Math.max(0, r.futureSaving))} da última parcela, corrigidos pela inflação</small></li>}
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
              <p className="dim">Valor presente das parcelas: {R$(r.pv)} = Σ parcela ÷ [1 + rendimento × (1 − IR)] até cada vencimento. IR regressivo por parcela; sem IOF (nenhuma sai antes de 30 dias).</p>
            </div>
          )}
        </>
      )}

      <footer className="wg-src">
        CDI {pct(cdiIn / 100)} a.a. {cdiLive ? `(Banco Central${cdiDate ? `, ${cdiDate}` : ""})` : "(valor de referência: fonte indisponível agora)"} · inflação inicial = IPCA de 12 meses (Banco Central) ·
        {" "}IR regressivo de 22,5% a 15% sobre o rendimento de cada parcela · cálculo educativo, não é recomendação
      </footer>
    </section>
  );
}
