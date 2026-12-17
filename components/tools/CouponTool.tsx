"use client";

import { useMemo, useState } from "react";
import { kindOf, simulateCouponBond, type CouponKind } from "@/lib/coupon-bonds";
import { todaySP } from "@/lib/calendar";
import type { TesouroBond } from "@/lib/tesouro";
import { Field, Formula, Num, Out, R$, Seg, Tool, Verdict, num, pct, useMode } from "./kit";

const dmy = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
const KIND_LABEL: Record<CouponKind, string> = {
  "NTN-F": "Prefixado com Juros Semestrais", "NTN-B": "IPCA+ com Juros Semestrais", RENDA: "Renda+", EDUCA: "Educa+",
};

/** Tesouro que paga antes do vencimento: cupons semestrais (NTN-F, NTN-B) e parcelas mensais (Renda+, Educa+), com IR por pagamento e reaplicação. */
export function CouponTool({ bonds, source, cdi, ipca }: { bonds: TesouroBond[]; source: string | null; cdi: number; ipca: number }) {
  const pro = useMode() === "pro";
  const options = useMemo(() => bonds.filter((b) => kindOf(b.name) && b.buyRate > 0), [bonds]);
  const [pick, setPick] = useState<string>(() => (options.find((b) => kindOf(b.name) === "NTN-B" && b.maturity.startsWith("2035")) ?? options.find((b) => kindOf(b.name) === "NTN-B"))?.name ?? options[0]?.name ?? "custom");
  const chosen = options.find((b) => b.name === pick) ?? null;
  const [cKind, setCKind] = useState<CouponKind>("NTN-B");
  const [cYear, setCYear] = useState(2035);
  const [cRate, setCRate] = useState(7.5);
  const [amount, setAmount] = useState(10000);
  const [ipcaIn, setIpca] = useState(+(ipca * 100).toFixed(2));
  const [reinvestMode, setReinvestMode] = useState<"sim" | "nao">("sim");
  const [reinvest, setReinvest] = useState(+(cdi * 100).toFixed(2));
  const [start] = useState(() => todaySP());

  const kind: CouponKind = chosen ? kindOf(chosen.name)! : cKind;
  const maturity = chosen ? chosen.maturity
    : kind === "RENDA" ? `${cYear + 19}-12-15` : kind === "EDUCA" ? `${cYear + 4}-12-15` : kind === "NTN-F" ? `${cYear}-01-01` : `${cYear}-05-15`;
  const rate = chosen ? chosen.buyRate : cRate;
  const s = useMemo(() => simulateCouponBond({
    kind, start, maturity, amount, rate: rate / 100, ipca: ipcaIn / 100, reinvest: reinvestMode === "sim" ? reinvest / 100 : null,
  }), [kind, start, maturity, amount, rate, ipcaIn, reinvestMode, reinvest]);

  // Gráfico por ano, só até o último pagamento
  const byYear = useMemo(() => {
    if (!s) return [];
    const m = new Map<string, { net: number; ir: number }>();
    for (const r of s.rows) { const y = r.paid.slice(0, 4); const o = m.get(y) ?? { net: 0, ir: 0 }; o.net += r.net; o.ir += r.ir; m.set(y, o); }
    return [...m.entries()];
  }, [s]);
  const maxY = Math.max(...byYear.map(([, v]) => v.net + v.ir), 1);
  const monthly = kind === "RENDA" || kind === "EDUCA";
  const shown = s ? (pro ? s.rows : s.rows.length > 8 ? [...s.rows.slice(0, 4), null, ...s.rows.slice(-3)] : s.rows) : [];

  return (
    <Tool id="cupons" title="Tesouro que paga antes do vencimento" tag="Cupons e renda mensal"
      intro={pro ? "Fluxo datado de NTN-F, NTN-B, Renda+ e Educa+: preço por DU/252, IR por pagamento pela tabela regressiva e reaplicação até o fim." : "Alguns títulos do Tesouro pagam juros a cada seis meses ou uma renda todo mês. Veja quando e quanto cai na conta, já com o imposto."}
      foot={<>Taxas: {source ?? "sem dados do Tesouro agora, use a opção personalizada"} · IPCA constante projetado · IR estimado por pagamento (custo proporcional) · sem taxa de custódia da B3 · simulação educativa.</>}>
      <div className="tool-grid">
        <div className="tf">
          <label htmlFor="cp-pick">Título</label>
          <select id="cp-pick" value={pick} onChange={(e) => setPick(e.target.value)}>
            {(Object.keys(KIND_LABEL) as CouponKind[]).map((k) => {
              const list = options.filter((b) => kindOf(b.name) === k);
              return list.length ? <optgroup key={k} label={KIND_LABEL[k]}>{list.map((b) => <option key={b.name} value={b.name}>{b.name.replace(/^Tesouro /, "")} · {k === "NTN-F" ? "" : "IPCA + "}{num(b.buyRate, 2)}%{b.live ? "" : " (fechamento)"}</option>)}</optgroup> : null;
            })}
            <option value="custom">Personalizado</option>
          </select>
        </div>
        {!chosen && <>
          <div className="tf">
            <label htmlFor="cp-kind">Tipo</label>
            <select id="cp-kind" value={cKind} onChange={(e) => setCKind(e.target.value as CouponKind)}>
              {(Object.keys(KIND_LABEL) as CouponKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </div>
          <Field label={monthly ? "Ano do 1º pagamento" : "Ano do vencimento"} value={cYear} onChange={(v) => setCYear(Math.round(Math.min(2090, Math.max(2027, v))))} min={2027} max={2090} decimals={0} />
          <Field label={cKind === "NTN-F" ? "Taxa prefixada" : "Juro real (IPCA +)"} suffix="% a.a." value={cRate} onChange={setCRate} step={0.1} max={30} />
        </>}
        <Field label="Valor aplicado" prefix="R$" value={amount} onChange={(v) => setAmount(Math.max(0, v))} step={1000} />
        {kind !== "NTN-F" && <Field label="IPCA projetado" suffix="% a.a." value={ipcaIn} onChange={setIpca} step={0.25} max={30} help="Começa no IPCA de 12 meses" />}
        <Seg label="Reaplicar o que recebe" value={reinvestMode} onChange={setReinvestMode} options={[["sim", "Sim"], ["nao", "Não, gasto"]]} />
        {reinvestMode === "sim" && <Field label="Reaplicado a" suffix="% a.a." value={reinvest} onChange={setReinvest} step={0.25} max={40} help="Bruta, com IR regressivo. Começa no CDI" />}
      </div>

      {!s ? <Verdict tone="warn">Sem pagamentos futuros para este título ou valor zerado.</Verdict> : <>
        <div className="tool-out">
          <Out label={monthly ? `${s.rows.length} parcelas mensais` : `${s.rows.length} pagamentos`} big hint={`de ${dmy(s.rows[0].paid)} a ${dmy(s.end)}`}><Num value={s.netTotal} fmt={R$} /></Out>
          <Out label="IR retido nos pagamentos" tone="down" hint={`bruto ${R$(s.grossTotal)}`}><Num value={s.irTotal} fmt={R$} /></Out>
          <Out label={reinvestMode === "sim" ? `Valor final em ${dmy(s.end)}` : "Total líquido recebido"} big tone="up" hint={`${pct(s.cagr)} a.a. líquido em ${num(s.years, 1)} anos`}><Num value={s.finalValue} fmt={R$} /></Out>
          {s.zero !== null && <Out label={kind === "NTN-B" ? "Mesmo prazo no IPCA+ sem cupom" : "Mesmo prazo no Prefixado sem cupom"} hint="mesma taxa, IR de 15% só no vencimento"><Num value={s.zero} fmt={R$} /></Out>}
          {pro && <Out label="PU relativo" hint={<Formula>Σ fluxo ÷ (1 + taxa)^(DU/252)</Formula>}>{num(s.pu, 4)}</Out>}
        </div>
        {s.zero !== null && (
          <Verdict tone="info">
            {reinvestMode === "sim"
              ? s.zero >= s.finalValue
                ? <>O título sem cupom termina com <strong>{R$(s.zero - s.finalValue)}</strong> a mais: o IR de cada cupom sai antes e a reaplicação a {pct(reinvest / 100)} não compensa.</>
                : <>Reaplicando os cupons a {pct(reinvest / 100)}, você termina com <strong>{R$(s.finalValue - s.zero)}</strong> a mais que no título sem cupom.</>
              : <>Com cupons você recebe dinheiro no caminho (útil para renda), mas paga IR a cada pagamento: compare reaplicando para ver o efeito no patrimônio final.</>}
          </Verdict>
        )}
        {monthly && <Verdict tone="info">{kind === "RENDA" ? `Renda+: 240 parcelas mensais (20 anos), corrigidas pelo IPCA, terminando no vencimento em ${dmy(maturity)}.` : `Educa+: 60 parcelas mensais (5 anos), corrigidas pelo IPCA, terminando no vencimento em ${dmy(maturity)}.`} Antes disso, o título só acumula.</Verdict>}

        <figure className="cp-chart" aria-label={`Pagamentos líquidos por ano, de ${byYear[0]?.[0]} a ${byYear.at(-1)?.[0]}`}>
          <div className="cp-bars">
            {byYear.map(([y, v]) => (
              <span key={y} title={`${y}: ${R$(v.net)} líquido · IR ${R$(v.ir)}`}>
                <i className="is-net" style={{ height: `${(v.net / maxY) * 100}%` }} />
                <i className="is-ir" style={{ height: `${(v.ir / maxY) * 100}%` }} />
              </span>
            ))}
          </div>
          <figcaption className="cp-axis"><span>{byYear[0]?.[0]}</span><span>líquido · <b className="down">IR</b> por ano</span><span>{byYear.at(-1)?.[0]}</span></figcaption>
        </figure>

        <div className="table-wrap dd-table" tabIndex={0} role="region" aria-label="Fluxo de pagamentos">
          <table>
            <thead><tr><th>Data</th><th>Tipo</th><th className="num">Dias / DU</th><th className="num">Bruto</th><th className="num">IR</th><th className="num">Líquido</th>{reinvestMode === "sim" && <th className="num">Reaplicado até o fim</th>}</tr></thead>
            <tbody>
              {shown.map((r, i) => r === null
                ? <tr key={`gap-${i}`}><td colSpan={reinvestMode === "sim" ? 7 : 6} className="dim">… {s.rows.length - 7} pagamentos (todos no modo Avançado)</td></tr>
                : <tr key={r.paid + i}>
                  <td title={r.paid !== r.date ? `Data contratual ${dmy(r.date)} não é dia útil` : undefined}>{dmy(r.paid)}{r.paid !== r.date ? " *" : ""}</td>
                  <td>{r.kind}</td><td className="num">{r.days} / {r.du}</td><td className="num">{R$(r.gross)}</td><td className="num">{R$(r.ir)}</td><td className="num">{R$(r.net)}</td>
                  {reinvestMode === "sim" && <td className="num">{R$(r.reinvested)}</td>}
                </tr>)}
            </tbody>
          </table>
        </div>
        <p className="dim" style={{ margin: "8px 0 0", fontSize: ".76rem" }}>
          {kind === "NTN-F" ? "Cupom de 10% a.a. (4,8809% por semestre) sobre R$ 1.000, em 1º/jan e 1º/jul." : kind === "NTN-B" ? "Cupom de 6% a.a. (2,9563% por semestre) sobre o valor corrigido pelo IPCA, a cada 6 meses até o vencimento." : "Parcelas iguais em termos reais, corrigidas pelo IPCA."}
          {" "}* pagamento no próximo dia útil. IR de cada pagamento pela tabela regressiva (22,5% a 15%) sobre o ganho daquele pagamento; a apuração oficial do agente de custódia pode diferir.
        </p>
      </>}
    </Tool>
  );
}
