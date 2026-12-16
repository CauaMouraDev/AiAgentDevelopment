"use client";

import { useMemo, useState } from "react";
import { PRODUTOS, TERM_BUCKETS, type Indexer, type ProductKind, type TermBucket } from "@/content/produtos";
import type { FixedIncomeCatalog } from "@/lib/fixed-income-catalog";
import { fmtBRL, fmtPct } from "@/lib/format";
import { IR5_CURTO } from "@/lib/ir-isentos";

const INDEXERS: Indexer[] = ["Selic", "CDI", "IPCA+", "Prefixado", "Poupança"];
const KINDS: ProductKind[] = ["Tesouro Direto", "CDB", "LCI", "LCA", "LC", "Debênture", "Debênture incentivada", "CRI", "CRA", "Poupança"];

type SortKey = "net" | "maturity" | "real";

function Chips<T extends string>({ label, options, value, onChange, render }: {
  label: string;
  options: readonly T[];
  value: T | "todos";
  onChange: (v: T | "todos") => void;
  render?: (v: T) => string;
}) {
  return (
    <div className="filter-row">
      <span className="filter-label">{label}</span>
      <div className="choice-group">
        <button type="button" className="choice" aria-pressed={value === "todos"} onClick={() => onChange("todos")}>Todos</button>
        {options.map((o) => (
          <button key={o} type="button" className="choice" aria-pressed={value === o} onClick={() => onChange(o)}>
            {render ? render(o) : o}
          </button>
        ))}
      </div>
    </div>
  );
}

const fmtDate = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "Sem vencimento");

export function FixedIncomeExplorer({ catalog }: { catalog: FixedIncomeCatalog }) {
  const [indexer, setIndexer] = useState<Indexer | "todos">("todos");
  const [kind, setKind] = useState<ProductKind | "todos">("todos");
  const [term, setTerm] = useState<TermBucket | "todos">("todos");
  const [exemptOnly, setExemptOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("net");

  const termLabel = (t: TermBucket) => TERM_BUCKETS.find((b) => b.id === t)!.label;

  const rows = useMemo(() => {
    const filtered = catalog.rows.filter(
      (r) =>
        (indexer === "todos" || r.indexer === indexer) &&
        (kind === "todos" || r.kind === kind) &&
        (term === "todos" || r.term === null || r.term === term) &&
        (!exemptOnly || r.taxExempt),
    );
    const val = (n: number | null) => (n === null ? -Infinity : n);
    return filtered.sort((a, b) =>
      sort === "maturity"
        ? (a.maturity ?? "0").localeCompare(b.maturity ?? "0")
        : sort === "real"
          ? val(b.realNetAnnual) - val(a.realNetAnnual)
          : val(b.netAnnual) - val(a.netAnnual),
    );
  }, [catalog.rows, indexer, kind, term, exemptOnly, sort]);

  const guides = PRODUTOS.filter(
    (p) =>
      (kind === "todos" || p.kind === kind) &&
      (indexer === "todos" || p.indexers.includes(indexer)) &&
      (term === "todos" || p.terms.includes(term)) &&
      (!exemptOnly || p.tax.startsWith("Isent")),
  );
  const hasOffers = catalog.rows.some((r) => r.kind !== "Tesouro Direto" && r.kind !== "Poupança");
  const bankKindSelected = kind !== "todos" && kind !== "Tesouro Direto" && kind !== "Poupança";

  return (
    <div>
      <div className="card filters">
        <Chips label="Indexador" options={INDEXERS} value={indexer} onChange={setIndexer} />
        <Chips label="Produto" options={KINDS} value={kind} onChange={setKind} />
        <Chips label="Prazo" options={TERM_BUCKETS.map((b) => b.id)} value={term} onChange={setTerm} render={termLabel} />
        <div className="filter-row">
          <span className="filter-label">Opções</span>
          <div className="choice-group">
            <button type="button" className="choice" aria-pressed={exemptOnly} onClick={() => setExemptOnly((v) => !v)}>Só isentos de IR</button>
            <label className="sr-only" htmlFor="fi-sort">Ordenar por</label>
            <select id="fi-sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} style={{ width: "auto" }}>
              <option value="net">Maior rentabilidade líquida</option>
              <option value="real">Maior rentabilidade real</option>
              <option value="maturity">Vencimento mais próximo</option>
            </select>
          </div>
        </div>
      </div>

      <p className="dim" style={{ margin: "14px 0" }}>
        {rows.length} {rows.length === 1 ? "opção encontrada" : "opções encontradas"}
        {catalog.market.cdi !== null && ` · CDI ${fmtPct(catalog.market.cdi)} a.a. (BCB, ${catalog.market.cdiRef})`}
        {catalog.market.ipca !== null && ` · IPCA 12m ${fmtPct(catalog.market.ipca)} (BCB, ${catalog.market.ipcaRef})`}
      </p>

      {catalog.unavailable.length > 0 && (
        <p className="notice" style={{ marginBottom: 14 }}>Dados indisponíveis no momento: {catalog.unavailable.join(" · ")}</p>
      )}

      {rows.length > 0 ? (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabela de renda fixa">
          <table>
            <thead>
              <tr>
                <th>Investimento</th>
                <th>Taxa</th>
                <th>Vencimento</th>
                <th className="num">Bruto a.a.*</th>
                <th className="num">Líquido a.a.*</th>
                <th className="num">Real a.a.*</th>
                <th>Garantia / liquidez</th>
                <th className="num">Mínimo</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.name}</strong>
                    <div className="dim">
                      <span className="tag">{r.kind}</span> {r.taxExempt && <span className="tag tag-good">Isento de IR</span>} {r.issuer}
                    </div>
                  </td>
                  <td>{r.rateLabel}{r.stale && <div className="dim">último fechamento ({fmtDate(r.referenceDate)}); fora da vitrine de compra agora</div>}</td>
                  <td>
                    {fmtDate(r.maturity)}
                    {r.years !== null && <div className="dim">{r.years < 1 ? (Math.max(1, Math.round(r.years * 12)) === 1 ? "1 mês" : `${Math.round(r.years * 12)} meses`) : `${r.years.toFixed(1).replace(".", ",")} anos`}</div>}
                  </td>
                  <td className="num">{r.grossAnnual === null ? "—" : fmtPct(r.grossAnnual)}</td>
                  <td className="num"><strong>{r.netAnnual === null ? "—" : fmtPct(r.netAnnual)}</strong></td>
                  <td className="num">{r.realNetAnnual === null ? "—" : fmtPct(r.realNetAnnual)}</td>
                  <td className="dim" style={{ whiteSpace: "normal", minWidth: 180 }}>{r.guarantee} · {r.liquidity}</td>
                  <td className="num">{r.minimum === null ? "—" : fmtBRL(r.minimum)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="notice notice-info">
          {bankKindSelected && !hasOffers
            ? `Ainda não há ofertas de ${kind} cadastradas pela equipe Monixing. Use o simulador abaixo para avaliar uma oferta que você recebeu e veja o guia do produto.`
            : "Nenhum investimento com esses filtros. Tente ampliar o prazo ou o indexador."}
        </p>
      )}

      <details className="dim" style={{ marginTop: 12 }}>
        <summary style={{ cursor: "pointer" }}>* Como as rentabilidades foram estimadas</summary>
        <ul style={{ paddingLeft: "1.2em" }}>
          {catalog.assumptions.map((a) => <li key={a}>{a}</li>)}
          <li>Fontes: Tesouro Direto (taxas de compra de agora, da vitrine oficial; títulos fora da vitrine aparecem com o último fechamento do Tesouro Transparente), Banco Central (Selic, CDI, IPCA, poupança) e ofertas cadastradas pela Monixing com data e fonte.</li>
        </ul>
      </details>

      <h3 style={{ marginTop: 36 }}>Guia dos produtos {kind !== "todos" || indexer !== "todos" || term !== "todos" ? "(com os filtros acima)" : ""}</h3>
      <div className="grid grid-3">
        {guides.map((p) => (
          <article key={p.kind} className="card">
            <h3 style={{ fontSize: "1.05rem" }}>{p.kind}</h3>
            <p className="muted" style={{ fontSize: "0.92rem" }}>{p.description}</p>
            <div className="kv"><span>Indexadores</span><span>{p.indexers.join(", ")}</span></div>
            <div className="kv"><span>Prazos comuns</span><span>{p.terms.map(termLabel).join(", ")}</span></div>
            <div className="kv"><span>IR</span><span>{p.tax}</span></div>
            <div className="kv"><span>Garantia</span><span>{p.guarantee}</span></div>
            <div className="kv"><span>Liquidez</span><span>{p.liquidity}</span></div>
            <div className="kv"><span>Risco</span><span>{p.risk}</span></div>
          </article>
        ))}
        {guides.length === 0 && <p className="muted">Nenhum produto corresponde a esses filtros.</p>}
      </div>

      <OfferSimulator cdi={catalog.market.cdi} ipca={catalog.market.ipca} />
    </div>
  );
}

/** Avalia uma oferta recebida (CDB, LCI, debênture...) com o CDI/IPCA do dia. */
function OfferSimulator({ cdi, ipca }: { cdi: number | null; ipca: number | null }) {
  const [indexer, setIndexer] = useState<"CDI" | "Prefixado" | "IPCA+">("CDI");
  const [rate, setRate] = useState(110);
  const [years, setYears] = useState(2);
  const [taxMode, setTaxMode] = useState<"tributado" | "isento" | "isento2027">("tributado");
  const exempt = taxMode !== "tributado";

  const base = indexer === "CDI" ? cdi : indexer === "IPCA+" ? ipca : 0;
  const gross =
    base === null ? null : indexer === "CDI" ? (base * rate) / 100 : indexer === "IPCA+" ? ((1 + rate / 100) * (1 + base / 100) - 1) * 100 : rate;
  const days = Math.round(years * 365);
  const regIr = days <= 180 ? 22.5 : days <= 360 ? 20 : days <= 720 ? 17.5 : 15;
  const ir = taxMode === "isento" ? 0 : taxMode === "isento2027" ? 5 : regIr; // Lei 15.588/2026: 5% para LCI/LCA/CRI/CRA emitidas a partir de 2027
  const net = gross === null ? null : (Math.pow(1 + (Math.pow(1 + gross / 100, years) - 1) * (1 - ir / 100), 1 / years) - 1) * 100;
  const real = net === null || ipca === null ? null : ((1 + net / 100) / (1 + ipca / 100) - 1) * 100;
  // Taxa equivalente: quanto um título tributado precisa pagar para empatar com um isento (e vice-versa)
  const equivalent = indexer === "CDI" ? (exempt ? (rate * (1 - ir / 100)) / (1 - regIr / 100) : rate * (1 - ir / 100)) : null;
  const equivalent2027 = indexer === "CDI" && !exempt ? (rate * (1 - ir / 100)) / 0.95 : null;

  return (
    <div className="card" style={{ marginTop: 36 }} id="simulador-oferta">
      <h3>Recebeu uma oferta? Simule aqui</h3>
      <p className="muted">Digite a taxa de um CDB, LCI, LCA, debênture ou CRI que você recebeu e compare com os títulos acima.</p>
      <div className="grid grid-4" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="os-idx">Indexador</label>
          <select id="os-idx" value={indexer} onChange={(e) => setIndexer(e.target.value as typeof indexer)}>
            <option value="CDI">% do CDI</option>
            <option value="Prefixado">Prefixado (% a.a.)</option>
            <option value="IPCA+">IPCA + (% a.a.)</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="os-rate">{indexer === "CDI" ? "Percentual do CDI" : "Taxa (% a.a.)"}</label>
          <input id="os-rate" type="number" step={0.5} min={0} max={300} value={rate} onChange={(e) => setRate(Math.max(0, +e.target.value || 0))} />
        </div>
        <div className="field">
          <label htmlFor="os-years">Prazo (anos)</label>
          <input id="os-years" type="number" step={0.5} min={0.25} max={40} value={years} onChange={(e) => setYears(Math.min(40, Math.max(0.25, +e.target.value || 1)))} />
        </div>
        <div className="field">
          <label htmlFor="os-ir">Imposto de renda</label>
          <select id="os-ir" value={taxMode} onChange={(e) => setTaxMode(e.target.value as typeof taxMode)}>
            <option value="tributado">Tributado (CDB, LC, debênture)</option>
            <option value="isento">Isento (LCI, LCA, CRI, CRA emitidos até 2026; incentivada)</option>
            <option value="isento2027">IR de 5% (LCI, LCA, CRI, CRA emitidos a partir de 2027)</option>
          </select>
        </div>
      </div>
      {gross === null ? (
        <p className="notice">{indexer === "CDI" ? "CDI" : "IPCA"} indisponível agora: não é possível estimar a rentabilidade.</p>
      ) : (
        <div className="grid grid-4" style={{ gap: 12 }}>
          <div className="stat"><div className="stat-label">Bruto estimado</div><div className="stat-value" style={{ fontSize: "1.4rem" }}>{fmtPct(gross)} a.a.</div></div>
          <div className="stat"><div className="stat-label">Líquido (IR {fmtPct(ir).replace(",00", "")})</div><div className="stat-value" style={{ fontSize: "1.4rem" }}>{fmtPct(net)} a.a.</div></div>
          <div className="stat"><div className="stat-label">Real (descontado IPCA)</div><div className="stat-value" style={{ fontSize: "1.4rem" }}>{real === null ? "—" : `${fmtPct(real)} a.a.`}</div></div>
          <div className="stat">
            <div className="stat-label">{exempt ? "Equivale a um CDB de" : "Equivale a uma LCI/LCA isenta de"}</div>
            <div className="stat-value" style={{ fontSize: "1.4rem" }}>{equivalent === null ? "—" : `${fmtPct(equivalent).replace(",00", "")} do CDI`}</div>
            {equivalent2027 !== null && <div className="stat-foot">ou {fmtPct(equivalent2027).replace(",00", "")} do CDI numa emitida a partir de 2027 (IR de 5%)</div>}
          </div>
        </div>
      )}
      <p className="dim" style={{ marginTop: 10 }}>Supõe CDI e IPCA constantes até o vencimento. Não considera risco de crédito, liquidez nem IOF. {IR5_CURTO}.</p>
    </div>
  );
}
