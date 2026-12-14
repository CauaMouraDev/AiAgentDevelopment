"use client";

import type { Cell, Dot, FiiData, StockData } from "@/lib/fundamentals-score";
import { scoreFii, scoreStock } from "@/lib/fundamentals-score";

const DOT_TXT: Record<Dot, string> = { good: "bom", mid: "neutro", bad: "ruim", na: "não se aplica" };
const VERDICT: Record<"fortes" | "mistos" | "fracos", string> = { fortes: "Fundamentos fortes", mistos: "Fundamentos mistos", fracos: "Fundamentos fracos" };
const money = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

function DotCell({ c }: { c: Cell }) {
  return (
    <td className={`ft-c is-${c.dot}`} title={c.why}>
      <span className="ft-dot" role="img" aria-label={DOT_TXT[c.dot]} />
      <span className="ft-v">{c.value}</span>
    </td>
  );
}

export function StockTable({ rows, weights }: { rows: StockData[]; weights: Record<string, number> }) {
  if (!rows.length) return null;
  const scored = rows.map((d) => ({ d, s: scoreStock(d) })).sort((a, b) => b.s.net - a.s.net);
  const heads = scored[0].s.cells;
  return (
    <div className="ft-wrap" role="region" aria-label="Indicadores das ações" tabIndex={0}>
      <table className="ft">
        <caption className="sr-only">Indicadores fundamentalistas das ações da carteira. Bolinha verde = bom, cinza = neutro, vermelha = ruim.</caption>
        <thead>
          <tr>
            <th scope="col" className="ft-sticky">Ação</th>
            <th scope="col">Leitura</th>
            <th scope="col">Preço</th>
            <th scope="col" title="Preço justo de Graham: raiz de 22,5 × LPA × VPA">Graham</th>
            <th scope="col" title="Preço-teto de Bazin: dividendos de 12 meses ÷ 6%">Bazin</th>
            {heads.map((h) => <th key={h.key} scope="col" title={h.why}>{h.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {scored.map(({ d, s }) => {
            const gUp = s.graham && d.price ? s.graham / d.price - 1 : null;
            const bUp = s.bazin && d.price ? s.bazin / d.price - 1 : null;
            const opp = s.verdict === "fortes" && ((gUp ?? -1) > 0.15 || (bUp ?? -1) > 0.1);
            return (
              <tr key={d.ticker}>
                <th scope="row" className="ft-sticky">
                  <b>{d.ticker}</b>
                  <small>{[d.name, d.sector].filter(Boolean).join(" · ") || " "}</small>
                  {weights[d.ticker] != null && <small className="ft-w">{weights[d.ticker].toFixed(1).replace(".", ",")}% da carteira</small>}
                </th>
                <td><span className={`ft-verdict is-${s.verdict}`}>{VERDICT[s.verdict]}</span>{opp && <span className="ft-opp">oportunidade pelos critérios</span>}
                  <small className="ft-count">{s.good} bons · {s.bad} ruins</small></td>
                <td className="ft-num">{money(d.price)}</td>
                <td className={`ft-num ${gUp == null ? "" : gUp > 0 ? "up" : "down"}`}>{money(s.graham)}{gUp != null && <small>{gUp > 0 ? "+" : ""}{(gUp * 100).toFixed(0)}%</small>}</td>
                <td className={`ft-num ${bUp == null ? "" : bUp > 0 ? "up" : "down"}`}>{money(s.bazin)}{bUp != null && <small>{bUp > 0 ? "+" : ""}{(bUp * 100).toFixed(0)}%</small>}</td>
                {s.cells.map((c) => <DotCell key={c.key} c={c} />)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function FiiTable({ rows, weights, cdi }: { rows: FiiData[]; weights: Record<string, number>; cdi: number }) {
  if (!rows.length) return null;
  const scored = rows.map((d) => ({ d, s: scoreFii(d, cdi) })).sort((a, b) => b.s.net - a.s.net);
  const heads = scored[0].s.cells;
  return (
    <div className="ft-wrap" role="region" aria-label="Indicadores dos FIIs" tabIndex={0}>
      <table className="ft">
        <caption className="sr-only">Indicadores dos fundos imobiliários da carteira. Bolinha verde = bom, cinza = neutro, vermelha = ruim.</caption>
        <thead>
          <tr>
            <th scope="col" className="ft-sticky">FII</th>
            <th scope="col">Leitura</th>
            <th scope="col">Cota</th>
            {heads.map((h) => <th key={h.key} scope="col" title={h.why}>{h.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {scored.map(({ d, s }) => (
            <tr key={d.ticker}>
              <th scope="row" className="ft-sticky">
                <b>{d.ticker}</b>
                <small>{d.segmento ?? " "}{s.tijolo ? " · tijolo" : " · papel ou fundo de fundos"}</small>
                {weights[d.ticker] != null && <small className="ft-w">{weights[d.ticker].toFixed(1).replace(".", ",")}% da carteira</small>}
              </th>
              <td><span className={`ft-verdict is-${s.verdict}`}>{VERDICT[s.verdict]}</span>
                {s.verdict === "fortes" && (d.pvp ?? 2) <= 1 && <span className="ft-opp">oportunidade pelos critérios</span>}
                <small className="ft-count">{s.good} bons · {s.bad} ruins</small></td>
              <td className="ft-num">{money(d.price)}</td>
              {s.cells.map((c) => <DotCell key={c.key} c={c} />)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Explicação de cada critério, para quem quer conferir. */
export function Criteria({ kind, cdi }: { kind: "acoes" | "fiis"; cdi: number }) {
  const sample = kind === "acoes"
    ? scoreStock({ ticker: "", price: null, pl: null, pvp: null, psr: null, dy: null, evEbit: null, evEbitda: null, mEbit: null, mLiq: null, liqCorr: 1, roic: null, roe: null, liq2m: null, patrimonio: null, divBrutPat: 1, cresRec5: null }).cells
    : scoreFii({ ticker: "", segmento: null, price: null, ffoYield: null, dy: null, pvp: null, marketCap: null, liquidity: null, imoveis: 3, precoM2: null, aluguelM2: null, capRate: 1, vacancia: null }, cdi).cells;
  return (
    <details className="ft-crit">
      <summary>Como cada indicador é avaliado</summary>
      <ul>{sample.map((c) => <li key={c.key}><b>{c.label}:</b> {c.why}.</li>)}</ul>
      {kind === "acoes" && <p className="dim">Bancos e seguradoras não têm liquidez corrente, dívida/PL, ROIC nem EV/EBIT comparáveis: esses itens aparecem como “n/a”. “Oportunidade pelos critérios” = fundamentos fortes e preço abaixo do justo de Graham (15% ou mais) ou do teto de Bazin (10% ou mais).</p>}
    </details>
  );
}
