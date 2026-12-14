"use client";

import { useMemo, useState } from "react";
import { cashVsInstallments, pricePmt } from "@/lib/tools";
import { Field, Formula, LineChart, Num, Out, R$, R$0, Seg, Tool, Verdict, num, pct, useMode } from "./kit";

/**
 * À vista com desconto × parcelado com o dinheiro rendendo.
 * `cdi` em decimal (0,1 = 10%); `cdiLive` diz se veio do Banco Central agora ou é valor de referência.
 */
export function CashVsInstallmentsTool({ cdi, cdiLive, cdiDate, id = "avista-parcelado" }: { cdi: number; cdiLive: boolean; cdiDate?: string; id?: string }) {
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

  const installment = kind === "sem" ? price / Math.max(1, n) : pricePmt(price, rate / 100, Math.max(1, n));
  const r = useMemo(
    () => cashVsInstallments({ price, discount: discount / 100, n, installment, firstNow: first === "ato", cdi: cdiIn / 100, cdiPct: cdiPct / 100, taxFree: where === "lci" }),
    [price, discount, n, installment, first, cdiIn, cdiPct, where],
  );
  const ok = price > 0 && Number.isFinite(installment);

  return (
    <Tool id={id} title="À vista ou parcelado?" tag="Compra inteligente"
      intro={pro
        ? "Valor presente das parcelas descontado pelo rendimento líquido (IR regressivo por fatia), juro efetivo embutido no parcelamento e saldo da reserva mês a mês."
        : "Se você tem o dinheiro, parcelar e deixar o valor rendendo pode sair mais barato que o desconto à vista. O rendimento funciona como um cashback: veja qual opção vence."}
      foot={<>CDI {pct(cdiIn / 100)} a.a. {cdiLive ? `(Banco Central${cdiDate ? `, ${cdiDate}` : ""})` : "(valor de referência: fonte indisponível agora)"} ·
        IR regressivo de 22,5% a 15% sobre o rendimento de cada parcela · cálculo educativo, não é recomendação</>}>
      <div className="tool-grid">
        <Field label="Preço anunciado (cheio)" prefix="R$" value={price} onChange={setPrice} step={100} />
        <Field label="Desconto à vista" suffix="%" value={discount} onChange={setDiscount} step={1} max={90} help="Pix ou boleto costumam dar de 3% a 10%" />
        <Field label="Número de parcelas" suffix="x" value={n} onChange={(v) => setN(Math.max(1, Math.min(48, Math.round(v))))} step={1} min={1} max={48} />
        <Seg label="Parcelamento" value={kind} onChange={setKind} options={[["sem", "Sem juros"], ["com", "Com juros"]]} />
        {kind === "com" && <Field label="Juros da loja" suffix="% a.m." value={rate} onChange={setRate} step={0.1} max={20} />}
        <Seg label="1ª parcela" value={first} onChange={setFirst} options={[["30", "Em 30 dias"], ["ato", "No ato"]]} />
        <Seg label="Dinheiro aplicado em" value={where} onChange={setWhere} options={[["cdb", "CDB/Tesouro (IR)"], ["lci", "LCI/LCA (isento)"]]} />
        <Field label="Rende" suffix="% do CDI" value={cdiPct} onChange={setCdiPct} step={5} max={200} />
        {pro && <Field label="CDI ao ano" suffix="%" value={cdiIn} onChange={setCdiIn} step={0.25} max={50} />}
      </div>
      <div className="tool-out">
        <Out label="À vista" hint={discount ? `${num(discount, discount % 1 ? 1 : 0)}% de desconto sobre ${R$0(price)}` : "sem desconto"}>
          <Num value={r.cash} fmt={R$} />
        </Out>
        <Out label="Parcelado" hint={`${n}x de ${R$(installment)}`}>
          <Num value={r.total} fmt={R$} />
        </Out>
        <Out label="Rendimento líquido (cashback)" tone="up" hint="o que a aplicação paga das parcelas">
          <Num value={r.earned} fmt={R$} />
        </Out>
        <Out label={r.saving >= 0 ? "Parcelar economiza" : "À vista economiza"} big tone={r.saving >= 0 ? "up" : "down"}
          hint={`em dinheiro de hoje · ${pct(Math.abs(r.savingPct))} do preço à vista`}>
          <Num value={Math.abs(r.saving)} fmt={R$} />
        </Out>
        {pro && <>
          <Out label="Valor presente das parcelas" hint={<Formula>Σ parcela ÷ (1 + rendimento líquido até o vencimento)</Formula>}><Num value={r.pv} fmt={R$} /></Out>
          <Out label="Juro embutido no parcelado" hint="TIR mensal em relação ao preço à vista"><Num value={r.implied} fmt={(v) => `${pct(v)} a.m.`} /></Out>
          <Out label="Sua aplicação rende" hint={`líquido, prazo médio das parcelas · bruto ${pct(r.grossMonthly)} a.m.`}><Num value={r.netMonthly} fmt={(v) => `${pct(v)} a.m.`} /></Out>
          <Out label="Sobra no fim" hint={`saldo no mês ${r.lastMonth}, líquido de IR`}><Num value={Math.max(0, r.futureSaving)} fmt={R$} /></Out>
        </>}
      </div>
      {ok && (
        <Verdict tone={r.winner === "parcelado" ? "good" : r.winner === "à vista" ? "warn" : "info"}>
          {r.winner === "empate" ? <>Dá praticamente no mesmo: escolha pelo que for mais confortável para o seu caixa.</>
            : r.winner === "parcelado" ? <>
              <strong>Parcele e deixe o dinheiro aplicado.</strong> Reservando {R$(r.cash)} hoje, o rendimento paga {R$(r.earned)} das parcelas e ainda
              {" "}sobram <strong>{R$(Math.max(0, r.futureSaving))}</strong> no fim. Isso só vale se o dinheiro ficar mesmo guardado até a última parcela.
            </> : <>
              <strong>Pague à vista.</strong> O desconto de {R$(r.total - r.cash)} {kind === "com" ? "e os juros da loja valem" : "vale"} mais do que o rendimento
              {" "}que você teria aplicando ({R$(r.earned)}).{Number.isFinite(r.implied) && r.implied > 0 && <> Parcelar equivale a pagar {pct(r.implied)} ao mês, e sua aplicação rende {pct(r.netMonthly)}.</>}
            </>}
          {where === "lci" && " Atenção: LCI e LCA novas têm carência mínima de 9 meses, então só funcionam se o dinheiro puder ficar parado nesse prazo."}
        </Verdict>
      )}
      {pro && ok && r.pot.length > 1 && (
        <>
          <LineChart label="Saldo aplicado reservado para a compra, mês a mês, já pagando as parcelas" height={130} fmtY={R$0}
            series={[{ name: "Reserva", cls: "tc-a", data: r.pot }]} />
          <p className="dim" style={{ margin: 0, fontSize: "0.82rem" }}>Saldo líquido (se resgatado) da reserva em cada mês, depois de pagar a parcela do mês.</p>
        </>
      )}
    </Tool>
  );
}
