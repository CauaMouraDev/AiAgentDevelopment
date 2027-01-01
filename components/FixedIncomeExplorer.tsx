"use client";

import { useEffect, useMemo, useState } from "react";
import { PRODUTOS, TERM_BUCKETS, type Indexer, type ProductKind, type TermBucket } from "@/content/produtos";
import type { FixedIncomeCatalog, FixedIncomeRow } from "@/lib/fixed-income-catalog";
import { fmtBRL, fmtPct } from "@/lib/format";
import { IR5_CURTO } from "@/lib/ir-isentos";
import { cdiEquivalence, cdiPctAnnual, irRate, netYield } from "@/lib/finance";

const INDEXERS: Indexer[] = ["Selic", "CDI", "IPCA+", "Prefixado", "Poupança"];
const KINDS: ProductKind[] = ["Tesouro Direto", "CDB", "LCI", "LCA", "LC", "Debênture", "Debênture incentivada", "CRI", "CRA", "Poupança"];

type SortKey = "net" | "maturity" | "real" | "minimum";
type Guarantee = "FGC" | "Governo" | "Sem garantia";
const GUARANTEES: Guarantee[] = ["FGC", "Governo", "Sem garantia"];
const guaranteeOf = (r: FixedIncomeRow): Guarantee => (r.guarantee.startsWith("FGC") ? "FGC" : r.guarantee.startsWith("Governo") ? "Governo" : "Sem garantia");
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const PAGE = 25;
type DebState = { status: "loading" } | { status: "ok"; rows: FixedIncomeRow[]; refDate: string | null; restored: boolean } | { status: "error"; error: string };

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
  const [guarantee, setGuarantee] = useState<Guarantee | "todos">("todos");
  const [amount, setAmount] = useState("");
  const [minRate, setMinRate] = useState("");
  const [query, setQuery] = useState("");
  const [showStress, setShowStress] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [deb, setDeb] = useState<DebState>({ status: "loading" });

  useEffect(() => {
    let alive = true;
    fetch("/api/renda-fixa/debentures")
      .then((r) => r.json())
      .then((j) => alive && setDeb(j.ok ? { status: "ok", rows: j.rows, refDate: j.refDate, restored: j.restored } : { status: "error", error: j.error ?? "indisponível" }))
      .catch(() => alive && setDeb({ status: "error", error: "não foi possível carregar" }));
    return () => { alive = false; };
  }, []);
  useEffect(() => setLimit(PAGE), [indexer, kind, term, exemptOnly, sort, guarantee, amount, minRate, query, showStress]);

  const termLabel = (t: TermBucket) => TERM_BUCKETS.find((b) => b.id === t)!.label;

  const allRows = useMemo(() => (deb.status === "ok" ? [...catalog.rows, ...deb.rows] : catalog.rows), [catalog.rows, deb]);
  const money = Number(amount.replace(/\./g, "").replace(",", "."));
  const rateMin = Number(minRate.replace(",", "."));

  const { rows, stressHidden } = useMemo(() => {
    const q = norm(query.trim());
    let stressHidden = 0;
    const filtered = allRows.filter((r) => {
      const ok =
        (indexer === "todos" || r.indexer === indexer) &&
        (kind === "todos" || r.kind === kind) &&
        (term === "todos" || r.term === null || r.term === term) &&
        (!exemptOnly || r.taxExempt) &&
        (guarantee === "todos" || guaranteeOf(r) === guarantee) &&
        (!(money > 0) || r.minimum === null || r.minimum <= money) &&
        (!(rateMin > 0) || (r.netAnnual !== null && r.netAnnual >= rateMin)) &&
        (!q || norm(`${r.name} ${r.issuer} ${r.code ?? ""}`).includes(q));
      if (ok && r.alert && !showStress) { stressHidden++; return false; }
      return ok;
    });
    const val = (n: number | null) => (n === null ? -Infinity : n);
    filtered.sort((a, b) =>
      sort === "maturity"
        ? (a.maturity ?? "9").localeCompare(b.maturity ?? "9")
        : sort === "real"
          ? val(b.realNetAnnual) - val(a.realNetAnnual)
          : sort === "minimum"
            ? (a.minimum ?? 0) - (b.minimum ?? 0)
            : val(b.netAnnual) - val(a.netAnnual),
    );
    return { rows: filtered, stressHidden };
  }, [allRows, indexer, kind, term, exemptOnly, sort, guarantee, money, rateMin, query, showStress]);

  const guides = PRODUTOS.filter(
    (p) =>
      (kind === "todos" || p.kind === kind) &&
      (indexer === "todos" || p.indexers.includes(indexer)) &&
      (term === "todos" || p.terms.includes(term)) &&
      (!exemptOnly || p.tax.startsWith("Isent")),
  );
  const hasOffers = allRows.some((r) => r.kind !== "Tesouro Direto" && r.kind !== "Poupança");
  const bankKindSelected = kind !== "todos" && kind !== "Tesouro Direto" && kind !== "Poupança";

  return (
    <div>
      <div className="card filters">
        <Chips label="Indexador" options={INDEXERS} value={indexer} onChange={setIndexer} />
        <Chips label="Produto" options={KINDS} value={kind} onChange={setKind} />
        <Chips label="Prazo" options={TERM_BUCKETS.map((b) => b.id)} value={term} onChange={setTerm} render={termLabel} />
        <Chips label="Garantia" options={GUARANTEES} value={guarantee} onChange={setGuarantee} />
        <div className="filter-row fi-inputs">
          <div className="field">
            <label htmlFor="fi-amount">Quanto quer investir (R$)</label>
            <input id="fi-amount" inputMode="decimal" placeholder="ex.: 5000" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="fi-rate">Rentabilidade líquida mínima (% a.a.)</label>
            <input id="fi-rate" inputMode="decimal" placeholder="ex.: 12" value={minRate} onChange={(e) => setMinRate(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="fi-q">Emissor ou código</label>
            <input id="fi-q" type="search" placeholder="ex.: Petrobras, Sabesp, VALE" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">Opções</span>
          <div className="choice-group">
            <button type="button" className="choice" aria-pressed={exemptOnly} onClick={() => setExemptOnly((v) => !v)}>Só isentos de IR</button>
            <button type="button" className="choice" aria-pressed={showStress} onClick={() => setShowStress((v) => !v)}>Mostrar papéis em estresse</button>
            <label className="sr-only" htmlFor="fi-sort">Ordenar por</label>
            <select id="fi-sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} style={{ width: "auto" }}>
              <option value="net">Maior rentabilidade líquida</option>
              <option value="real">Maior rentabilidade real</option>
              <option value="maturity">Vencimento mais próximo</option>
              <option value="minimum">Menor valor para começar</option>
            </select>
          </div>
        </div>
      </div>

      <p className="dim" style={{ margin: "14px 0" }}>
        {rows.length} {rows.length === 1 ? "opção encontrada" : "opções encontradas"}
        {catalog.market.cdi !== null && ` · CDI ${fmtPct(catalog.market.cdi)} a.a. (BCB, ${catalog.market.cdiRef})`}
        {catalog.market.ipca !== null && ` · IPCA 12m ${fmtPct(catalog.market.ipca)} (BCB, ${catalog.market.ipcaRef})`}
        {deb.status === "loading" && " · carregando debêntures da ANBIMA…"}
        {deb.status === "ok" && ` · ${deb.rows.length} debêntures com taxa da ANBIMA de ${fmtDate(deb.refDate)}${deb.restored ? " (cópia salva; a fonte não respondeu agora)" : ""}`}
        {stressHidden > 0 && ` · ${stressHidden} em estresse ocultas`}
      </p>
      {deb.status === "error" && <p className="notice" style={{ marginBottom: 14 }}>Debêntures (ANBIMA): {deb.error}. As demais opções seguem abaixo.</p>}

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
              {rows.slice(0, limit).map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.name}</strong>
                    <div className="dim">
                      <span className="tag">{r.kind}</span> {r.taxExempt && <span className="tag tag-good">Isento de IR</span>} {r.issuer}
                    </div>
                    {r.link && <a className="dim" href={r.link} target="_blank" rel="noopener noreferrer">Ficha na ANBIMA (incentivada? rating?)</a>}
                  </td>
                  <td>
                    {r.rateLabel}
                    {r.note && <div className="dim">{r.note}</div>}
                    {r.alert && <div className="fi-alert">{r.alert}</div>}
                    {r.stale && <div className="dim">último fechamento ({fmtDate(r.referenceDate)}); fora da vitrine de compra agora</div>}</td>
                  <td>
                    {fmtDate(r.maturity)}
                    {r.years !== null && <div className="dim">{r.years < 1 ? (Math.max(1, Math.round(r.years * 12)) === 1 ? "1 mês" : `${Math.round(r.years * 12)} meses`) : `${r.years.toFixed(1).replace(".", ",")} anos`}</div>}
                  </td>
                  <td className="num">{r.grossAnnual === null ? "—" : fmtPct(r.grossAnnual)}</td>
                  <td className="num"><strong>{r.netAnnual === null ? "—" : fmtPct(r.netAnnual)}</strong></td>
                  <td className="num">{r.realNetAnnual === null ? "—" : fmtPct(r.realNetAnnual)}</td>
                  <td className="dim" style={{ whiteSpace: "normal", minWidth: 180 }}>{r.guarantee} · {r.liquidity}</td>
                  <td className="num">{r.minimum === null ? "—" : fmtBRL(r.minimum)}{r.code && <div className="dim">1 unidade (PU)</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > limit && (
            <div style={{ textAlign: "center", padding: 12 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + PAGE * 2)}>Mostrar mais ({rows.length - limit} restantes)</button>
            </div>
          )}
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
          <li>Debêntures: taxa indicativa diária da ANBIMA (referência oficial do mercado secundário), que é o retorno de quem compra hoje pelo preço de mercado e leva até o vencimento. O valor mínimo é o preço de 1 debênture (PU). Compra pela corretora no mercado secundário: a oferta e o preço variam entre corretoras e podem não estar disponíveis. O líquido supõe IR regressivo; debêntures incentivadas (Lei 12.431) são isentas para pessoa física, confira na ficha da ANBIMA. Não têm FGC.</li>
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
    base === null ? null : indexer === "CDI" ? cdiPctAnnual(base / 100, rate / 100) * 100 : indexer === "IPCA+" ? ((1 + rate / 100) * (1 + base / 100) - 1) * 100 : rate;
  const days = Math.round(years * 365);
  const regIr = irRate(days) * 100;
  const ir = taxMode === "isento" ? 0 : taxMode === "isento2027" ? 5 : regIr; // Lei 15.588/2026: 5% para LCI/LCA/CRI/CRA/LIG emitidas ou integralizadas a partir de 2027
  // Mesmo motor das ferramentas: IOF (se < 30 dias) e IR sobre o rendimento, nunca sobre o capital
  const net = gross === null ? null : (Math.pow(1 + netYield(Math.pow(1 + gross / 100, years) - 1, days, exempt ? ir / 100 : undefined, !exempt).net, 1 / years) - 1) * 100;
  const real = net === null || ipca === null ? null : ((1 + net / 100) / (1 + ipca / 100) - 1) * 100;
  // Taxa equivalente exata (rendimentos líquidos após capitalização diária, IOF incluído): mesmo motor das ferramentas
  const eqDays = Math.max(1, days);
  const equivalent = indexer === "CDI" && cdi !== null
    ? 100 * (exempt
      ? cdiEquivalence({ cdi: cdi / 100, days: eqDays, lciPct: rate / 100, cdbPct: 1, lciTax: ir / 100 }).cdbEquivalent
      : cdiEquivalence({ cdi: cdi / 100, days: eqDays, lciPct: 1, cdbPct: rate / 100, lciTax: 0 }).lciEquivalent)
    : null;
  const equivalent2027 = indexer === "CDI" && !exempt && cdi !== null
    ? 100 * cdiEquivalence({ cdi: cdi / 100, days: eqDays, lciPct: 1, cdbPct: rate / 100, lciTax: 0.05 }).lciEquivalent
    : null;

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
            <option value="isento">Isento (LCI, LCA, CRI, CRA, LIG emitidos e integralizados até 2026; incentivada)</option>
            <option value="isento2027">IR de 5% (LCI, LCA, CRI, CRA, LIG emitidos ou integralizados a partir de 2027)</option>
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
            {equivalent2027 !== null && <div className="stat-foot">ou {fmtPct(equivalent2027).replace(",00", "")} do CDI numa emitida ou integralizada a partir de 2027 (IR de 5%)</div>}
          </div>
        </div>
      )}
      <p className="dim" style={{ marginTop: 10 }}>Supõe CDI e IPCA constantes até o vencimento. Não considera risco de crédito, liquidez nem IOF. {IR5_CURTO}.</p>
    </div>
  );
}
