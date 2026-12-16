"use client";

import { useEffect, useState } from "react";
import type { Dossier } from "@/lib/asset-dossier";

const brl = (v: number, d = 2) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: d, maximumFractionDigits: Math.max(d, 4) });
const dmy = (iso: string) => iso.split("-").reverse().join("/");
const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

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

      <div className="ad-grid">
        {d.sections.map((s, i) => (
          <section key={i} className="ad-sec" aria-label={s.title || "Dados"}>
            {s.title && <h5>{s.title}</h5>}
            <dl>
              {s.pairs.map((p, j) => p.value
                ? <div key={j}><dt>{p.label}</dt><dd>{p.value}</dd></div>
                : <div key={j} className="ad-sub"><dt>{p.label.replace(/^— /, "")}</dt></div>)}
            </dl>
          </section>
        ))}
      </div>

      <h5 className="ad-h">Proventos</h5>
      {d.paid ? (
        <>
          <div className="ad-kpis">
            <div><span>Dividend yield (12 meses)</span><strong>{d.paid.dy12 != null ? `${d.paid.dy12.toFixed(2).replace(".", ",")}%` : "—"}</strong>
              <small>{d.paid.price ? `${brl(d.paid.sum12)} por ${d.type === "fii" ? "cota" : "ação"} ÷ preço ${brl(d.paid.price)}` : ""}</small></div>
            <div><span>Pago em 12 meses</span><strong>{brl(d.paid.sum12)}</strong><small>por {d.type === "fii" ? "cota" : "ação"}, soma pelas datas ex</small></div>
            <div><span>Último provento</span><strong>{brl(d.paid.rows[0].amount)}</strong><small>data ex {dmy(d.paid.rows[0].exDate)}</small></div>
            {qty ? <div><span>Sua posição ({qty} {d.type === "fii" ? "cotas" : "ações"})</span><strong>{brl(d.paid.sum12 * qty)}</strong><small>em 12 meses, se tivesse essa quantidade o período todo{d.type === "acao" ? "; JCP tem 15% de IR na fonte" : ""}</small></div> : null}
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
