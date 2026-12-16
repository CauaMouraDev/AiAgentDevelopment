"use client";

import { useEffect, useState } from "react";
import type { Dossier } from "@/lib/asset-dossier";

const brl = (v: number, d = 2, max = 4) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: d, maximumFractionDigits: Math.max(d, max) });
const dmy = (iso: string) => iso.split("-").reverse().join("/");
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

type P = { label: string; value: string };
/** Organização por tema (valuation, endividamento, eficiência, rentabilidade, crescimento), com explicação própria de cada indicador. */
const STOCK_GROUPS: Array<{ title: string; items: Array<[string, string, string?]> }> = [
  { title: "Valuation", items: [
    ["Div. Yield", "Dividend yield segundo o Fundamentus (proventos de 12 meses ÷ preço).", "Div. yield (Fundamentus)"],
    ["P/L", "Preço ÷ lucro por ação: quantos anos de lucro atual pagariam o preço."],
    ["P/VP", "Preço ÷ patrimônio por ação. Abaixo de 1, a bolsa paga menos que o valor contábil."],
    ["EV / EBITDA", "Valor da firma (mercado + dívida líquida) ÷ geração de caixa operacional."],
    ["EV / EBIT", "Valor da firma ÷ lucro operacional."],
    ["P/EBIT", "Preço ÷ lucro operacional por ação."],
    ["PSR", "Preço ÷ receita líquida por ação.", "P/Receita (PSR)"],
    ["P/Ativos", "Preço ÷ ativos totais por ação."],
    ["P/Cap. Giro", "Preço ÷ capital de giro por ação."],
    ["P/Ativ Circ Liq", "Preço ÷ ativo circulante líquido por ação.", "P/Ativo circ. líq."],
    ["LPA", "Lucro líquido de 12 meses por ação."],
    ["VPA", "Patrimônio líquido por ação."],
  ] },
  { title: "Endividamento e liquidez", items: [
    ["Dív Líq / Patrim", "Dívida líquida ÷ patrimônio líquido. Negativo: caixa maior que a dívida.", "Dív. líquida / PL"],
    ["Liquidez Corr", "Ativo circulante ÷ passivo circulante. Acima de 1, cobre as obrigações de curto prazo.", "Liquidez corrente"],
  ] },
  { title: "Eficiência", items: [
    ["Marg. Bruta", "Lucro bruto ÷ receita líquida.", "Margem bruta"],
    ["Marg. EBIT", "Lucro operacional ÷ receita líquida.", "Margem EBIT"],
    ["Marg. Líquida", "Lucro líquido ÷ receita líquida.", "Margem líquida"],
  ] },
  { title: "Rentabilidade", items: [
    ["ROE", "Lucro líquido ÷ patrimônio líquido."],
    ["ROIC", "Lucro operacional ÷ capital investido (patrimônio + dívida)."],
    ["EBIT / Ativo", "Lucro operacional ÷ ativos totais."],
    ["Giro Ativos", "Receita líquida ÷ ativos totais.", "Giro dos ativos"],
  ] },
  { title: "Crescimento", items: [["Cres. Rec (5a)", "Crescimento médio anual da receita nos últimos 5 anos.", "Receita, 5 anos (a.a.)"]] },
];
const FII_GROUPS: typeof STOCK_GROUPS = [
  { title: "Indicadores do fundo", items: [
    ["P/VP", "Cotação ÷ valor patrimonial por cota."],
    ["VP/Cota", "Patrimônio líquido ÷ número de cotas.", "Valor patrimonial por cota"],
    ["FFO Yield", "Resultado operacional (FFO) de 12 meses ÷ valor de mercado."],
    ["FFO/Cota", "Resultado operacional de 12 meses por cota."],
    ["Div. Yield", "Rendimentos de 12 meses ÷ cotação, segundo o Fundamentus.", "Div. yield (Fundamentus)"],
    ["Dividendo/cota", "Rendimentos de 12 meses por cota, segundo o Fundamentus."],
  ] },
  { title: "Imóveis e portfólio", items: [
    ["Qtd imóveis", ""], ["Área (m2)", "", "Área (m²)"], ["Cap Rate", "Receita de aluguel ÷ valor dos imóveis."], ["Aluguel/m2", "", "Aluguel por m²"],
    ["Preço do m2", "", "Preço do m²"], ["Vacância Média", "Área vaga ÷ área total."], ["Imóveis/PL do FII", "Peso dos imóveis no patrimônio; o resto são títulos e cotas de outros fundos.", "Imóveis / PL"],
  ] },
];
const PROFILE = ["Empresa", "Nome", "Tipo", "Setor", "Subsetor", "Segmento", "Gestão", "Mandato", "Últ balanço processado", "Últ Info Trimestral", "Relatório"];
const MARKET = ["Cotação", "Data últ cot", "Min 52 sem", "Max 52 sem", "Valor de mercado", "Valor da firma", "Nro. Ações", "Nro. Cotas", "Vol $ méd (2m)"];

/** Valores em reais grandes ficam legíveis (589.940.000.000 → R$ 589,94 bi); o valor exato vai no title. */
function money(label: string, v: string) {
  if (!/^-?[\d.]+$/.test(v) || /nro|qtd|área|cotas|ações/i.test(label)) return v;
  const n = Number(v.replace(/\./g, ""));
  if (!Number.isFinite(n) || Math.abs(n) < 1e6) return v;
  const [d, u] = Math.abs(n) >= 1e9 ? [1e9, "bi"] : [1e6, "mi"];
  return `R$ ${(n / d).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} ${u}`;
}

function Kv({ rows }: { rows: Array<{ label: string; value: string; why?: string; raw?: string }> }) {
  return (
    <dl>
      {rows.map((r, i) => (
        <div key={i} title={r.why || undefined}><dt>{r.label}{r.why ? <span className="sr-only">: {r.why}</span> : null}</dt><dd title={r.raw}>{r.value}</dd></div>
      ))}
    </dl>
  );
}

function Fundamentals({ d }: { d: Dossier }) {
  const all = new Map<string, string>();
  const used = new Set<string>();
  for (const s of d.sections) for (const p of s.pairs) if (!all.has(p.label)) all.set(p.label, p.value);
  const pick = (labels: string[]) => labels.filter((l) => all.has(l)).map((l) => { used.add(l); const v = all.get(l)!; const m = money(l, v); return { label: l, value: m, raw: m !== v ? v : undefined }; });
  const groups = (d.type === "fii" ? FII_GROUPS : STOCK_GROUPS).map((g) => ({
    title: g.title,
    rows: g.items.filter(([l]) => all.has(l)).map(([l, why, nice]) => { used.add(l); return { label: nice ?? l, value: all.get(l)!, why }; }),
  })).filter((g) => g.rows.length);
  if (d.type === "acao" && d.paid?.dy12 != null) groups[0]?.rows.unshift({ label: "Dividend yield (12 m)", value: `${d.paid.dy12.toFixed(2).replace(".", ",")}%`, why: "Proventos com data ex nos últimos 12 meses ÷ preço atual." });
  if (d.type === "fii" && d.paid?.dy12 != null) groups[0]?.rows.unshift({ label: "Dividend yield (12 m)", value: `${d.paid.dy12.toFixed(2).replace(".", ",")}%`, why: "Rendimentos com data ex nos últimos 12 meses ÷ cotação atual." });
  const profile = pick(PROFILE), market = pick(MARKET);
  // Balanço e resultado: tabelas contábeis
  const osc = d.sections.find((s) => /oscila/i.test(s.title));
  osc?.pairs.forEach((p) => used.add(p.label));
  const bal = d.sections.filter((s) => /balan/i.test(s.title));
  const res12 = d.sections.find((s) => /resultado/i.test(s.title) && /12 meses/i.test(s.title));
  const res3 = d.sections.find((s) => /resultado/i.test(s.title) && /3 meses/i.test(s.title));
  const fiiRes = d.sections.find((s) => /^resultado$/i.test(s.title));
  const dre: Array<{ label: string; a?: string; b?: string }> = [];
  if (res12 || res3) {
    for (const p of [...(res12?.pairs ?? []), ...(res3?.pairs ?? [])]) if (!dre.some((r) => r.label === p.label)) dre.push({ label: p.label });
    for (const r of dre) { r.a = res12?.pairs.find((p) => p.label === r.label)?.value; r.b = res3?.pairs.find((p) => p.label === r.label)?.value; }
  } else if (fiiRes) {
    for (const p of fiiRes.pairs) {
      const m = p.label.match(/^(.*) \(últimos (12|3) meses\)$/);
      const k = m ? m[1] : p.label;
      let r = dre.find((x) => x.label === k); if (!r) { r = { label: k }; dre.push(r); }
      if (!m || m[2] === "12") r.a = p.value; else r.b = p.value;
    }
  }
  const others = d.sections.filter((s) => !/oscila|balan|resultado/i.test(s.title)).flatMap((s) => s.pairs).filter((p) => !used.has(p.label) && !["Papel", "FII"].includes(p.label));

  return (
    <>
      {(profile.length > 0 || market.length > 0) && (
        <div className="ad-grid">
          {profile.length > 0 && <section className="ad-sec" aria-label="Perfil"><h5>Perfil</h5><Kv rows={profile} /></section>}
          {market.length > 0 && <section className="ad-sec" aria-label="Mercado"><h5>Mercado</h5><Kv rows={market} /></section>}
        </div>
      )}
      <h5 className="ad-h">Indicadores</h5>
      <div className="ad-grid">
        {groups.map((g) => <section key={g.title} className="ad-sec" aria-label={g.title}><h5>{g.title}</h5><Kv rows={g.rows} /></section>)}
        {others.length > 0 && <section className="ad-sec" aria-label="Outros dados"><h5>Outros dados</h5><Kv rows={others.map((p) => ({ label: p.label, value: money(p.label, p.value) }))} /></section>}
      </div>
      {osc && osc.pairs.length > 0 && (
        <>
          <h5 className="ad-h">Rentabilidade da cotação</h5>
          <div className="ad-osc">{osc.pairs.map((p, i) => <div key={i}><span>{p.label}</span><strong className={p.value.startsWith("-") ? "down" : "up"}>{p.value}</strong></div>)}</div>
        </>
      )}
      {(bal.length > 0 || dre.length > 0) && (
        <>
          <h5 className="ad-h">Demonstrações contábeis</h5>
          <div className="ad-grid">
            {bal.map((b, i) => <section key={i} className="ad-sec" aria-label="Balanço patrimonial"><h5>Balanço patrimonial</h5><Kv rows={b.pairs.map((p) => { const m = money(p.label, p.value); return { label: p.label, value: m, raw: m !== p.value ? p.value : undefined }; })} /></section>)}
            {dre.length > 0 && (
              <section className="ad-sec" aria-label="Demonstração de resultados">
                <h5>{d.type === "fii" ? "Resultado do fundo" : "Demonstração de resultados (DRE)"}</h5>
                <table className="ad-dre">
                  <thead><tr><th scope="col"><span className="sr-only">Conta</span></th><th scope="col">12 meses</th><th scope="col">3 meses</th></tr></thead>
                  <tbody>{dre.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td title={r.a}>{r.a ? money(r.label, r.a) : "—"}</td><td title={r.b}>{r.b ? money(r.label, r.b) : "—"}</td></tr>)}</tbody>
                </table>
              </section>
            )}
          </div>
        </>
      )}
    </>
  );
}

/**
 * Ficha contábil do ativo: tudo o que as fontes públicas publicam, como publicam.
 * Nada é estimado aqui; campos ausentes na fonte simplesmente não aparecem.
 */
export function AssetDossier({ symbol, qty }: { symbol: string; qty?: number | null }) {
  const [d, setD] = useState<(Dossier & { restored?: boolean }) | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    setD(null); setErr(null);
    fetch(`/api/carteira/ficha?t=${encodeURIComponent(symbol)}`, { signal: ctl.signal })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Falha"); setD(j); })
      .catch((e) => { if (!ctl.signal.aborted) setErr(e instanceof Error ? e.message : "Falha ao carregar"); });
    return () => ctl.abort();
  }, [symbol]);

  if (err) return <p className="dim ad-msg" role="status">{err} Confira os documentos oficiais na B3 e na CVM.</p>;
  if (!d) return <p className="dim ad-msg" role="status">Buscando a ficha de {symbol} nas fontes públicas...</p>;

  // Pagamentos já anunciados (data de pagamento futura na tabela do Fundamentus), agrupados por data
  const upcoming = (() => {
    const t = d.dividends; if (!t) return [];
    const col = (re: RegExp) => t.head.findIndex((h) => re.test(h));
    const ip = col(/pagamento/i), iv = col(/valor/i), ik = col(/tipo/i);
    if (ip < 0) return [];
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    const iso = (x: string) => x.split("/").reverse().join("-");
    const kindName = (k: string) => /jrs|juros/i.test(k) ? "JCP" : /divid/i.test(k) ? "dividendo" : /rend/i.test(k) ? "rendimento" : k.toLowerCase();
    const by = new Map<string, { date: string; sum: number; kinds: Set<string> }>();
    for (const r of t.rows) {
      if (!/^\d{2}\/\d{2}\/\d{4}$/.test(r[ip] ?? "") || iso(r[ip]) < today) continue;
      const g = by.get(r[ip]) ?? { date: r[ip], sum: 0, kinds: new Set<string>() };
      if (iv >= 0) g.sum += Number((r[iv] ?? "0").replace(/\./g, "").replace(",", ".")) || 0;
      if (ik >= 0 && r[ik]) g.kinds.add(kindName(r[ik]));
      by.set(r[ip], g);
    }
    return [...by.values()].sort((a, b) => iso(a.date).localeCompare(iso(b.date)));
  })();
  const next = upcoming[0];
  const unit = d.type === "fii" ? "cota" : "ação";

  return (
    <div className="ad">
      <p className="ad-head">
        <strong>{d.ticker}</strong> <span className="dim">· {d.type === "fii" ? "fundo imobiliário / Fiagro / FI-Infra" : "ação"}</span>
        <span className="dim ad-time">Lido em {when(d.fetchedAt)}{d.restored ? " (última leitura salva; a fonte não respondeu agora)" : ""}</span>
      </p>

      {d.refDate && (
        <p className={d.stale ? "notice ad-stale" : "dim ad-ref"} role={d.stale ? "note" : undefined}>
          {d.stale
            ? <>Atenção: os dados contábeis desta fonte são do demonstrativo de <strong>{d.refDate}</strong>, defasados. Preço e oscilações são atuais; para balanço e rendimentos recentes, use os documentos oficiais abaixo.</>
            : <>Dados contábeis do demonstrativo de {d.refDate}.</>}
        </p>
      )}
      {(d.notes ?? []).map((n, i) => <p key={i} className="notice ad-stale">{n}</p>)}

      <Fundamentals d={d} />

      <h5 className="ad-h">Proventos</h5>
      {d.paid ? (
        <>
          <div className="ad-kpis">
            {next && <div className="is-next"><span>Próximo pagamento</span><strong>{next.date}</strong><small>{next.sum ? `${brl(next.sum)} por ${unit}` : ""}{next.kinds.size ? ` (${[...next.kinds].join(" + ")})` : ""}{qty && next.sum ? ` · ≈ ${brl(qty * next.sum, 2, 2)} na sua posição, bruto` : ""}{upcoming.length > 1 ? `. Também anunciado: ${upcoming.slice(1, 4).map((u) => `${u.date} (${brl(u.sum)})`).join(", ")}` : ""}</small></div>}
            <div><span>Dividend yield (12 meses)</span><strong>{d.paid.dy12 != null ? `${d.paid.dy12.toFixed(2).replace(".", ",")}%` : "—"}</strong>
              <small>{d.paid.price ? `${brl(d.paid.sum12)} por ${d.type === "fii" ? "cota" : "ação"} ÷ preço ${brl(d.paid.price)}` : ""}</small></div>
            <div><span>Pago em 12 meses</span><strong>{brl(d.paid.sum12)}</strong><small>por {d.type === "fii" ? "cota" : "ação"}, soma pelas datas ex</small></div>
            <div><span>Último provento</span><strong>{brl(d.paid.rows[0].amount)}</strong><small>data ex {dmy(d.paid.rows[0].exDate)}</small></div>
            {qty ? <div><span>Sua posição ({qty} {d.type === "fii" ? "cotas" : "ações"})</span><strong>{brl(d.paid.sum12 * qty, 2, 2)}</strong><small>em 12 meses, se tivesse essa quantidade o período todo{d.type === "acao" ? "; JCP tem 15% de IR na fonte" : ""}</small></div> : null}
          </div>
          <details className="as-why">
            <summary>Proventos por data ex ({d.paid.rows.length} últimos)</summary>
            <div className="table-wrap ad-table" role="region" aria-label={`Proventos de ${d.ticker} por data ex`} tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Data ex</th><th scope="col">Valor por {d.type === "fii" ? "cota" : "ação"}</th></tr></thead>
                <tbody>{d.paid.rows.map((r, i) => <tr key={i}><td>{dmy(r.exDate)}</td><td>{brl(r.amount)}</td></tr>)}</tbody>
              </table>
            </div>
          </details>
        </>
      ) : null}
      {d.dividends && d.dividends.rows.length ? (
        <details className="as-why" open={!d.paid}>
          <summary>Datas com e de pagamento (Fundamentus)</summary>
          <div className="table-wrap ad-table" role="region" aria-label={`Datas de pagamento de ${d.ticker}`} tabIndex={0}>
            <table>
              {d.dividends.head.length > 0 && <thead><tr>{d.dividends.head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>}
              <tbody>{d.dividends.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      ) : !d.paid ? <p className="dim">As fontes não listam proventos para este código.</p> : null}
      <p className="dim ad-note">Data ex: primeiro pregão em que o ativo já é negociado sem direito ao provento (a data com é o pregão anterior). Dividend yield = soma dos proventos com data ex nos últimos 12 meses ÷ preço atual; é passado, não garante pagamentos futuros.</p>

      <h5 className="ad-h">{d.docsLabel}</h5>
      {d.docs.length > 0 && (
        <ul className="ad-docs">
          {d.docs.map((x, i) => <li key={i}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a>{x.date && <span className="dim"> · {x.date}</span>}</li>)}
        </ul>
      )}
      <ul className="ad-docs ad-links">
        {d.links.map((x, i) => <li key={i}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.label}</a></li>)}
      </ul>

      <p className="ad-src dim">
        Fontes: {d.sources.map((s, i) => <span key={i}>{i ? ", " : ""}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>{s.ok ? "" : " (indisponível agora)"}</span>)}.
        Valores como a fonte publica, a partir dos demonstrativos entregues à CVM; podem ter defasagem de um trimestre. Governança, fatos relevantes e relatórios completos ficam nos links oficiais acima. Educativo, não é recomendação.
      </p>
    </div>
  );
}
