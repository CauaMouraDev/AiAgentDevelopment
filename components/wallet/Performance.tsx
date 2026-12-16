"use client";

import { useState } from "react";
import { AssetDossier } from "@/components/AssetDossier";
import type { PerfResponse } from "@/app/api/carteira/desempenho/route";
import { cryptoIdOf, fmtDate, isRF, isRV, kindLabel, rateLabel, rfEstimate, taxFree, type Holding } from "@/lib/wallet";

const brl = (v: number, d = 2) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v: number | null | undefined, signed = true) =>
  v == null || !Number.isFinite(v) ? "—" : `${signed && v > 0 ? "+" : ""}${v.toFixed(2).replace(".", ",")}%`;
const tone = (v: number | null | undefined) => (v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "");
const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");

function Spark({ data }: { data: number[] }) {
  if (data.length < 2) return null;
  const min = Math.min(...data), max = Math.max(...data), w = 96, h = 28;
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - ((v - min) / (max - min || 1)) * h).toFixed(1)}`).join(" ");
  const up = data.at(-1)! >= data[0];
  return <svg className={`pf-spark ${up ? "up" : "down"}`} viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden><polyline points={pts} pathLength={1} /></svg>;
}

function Range({ low, high, price }: { low: number | null; high: number | null; price: number }) {
  if (low == null || high == null || high <= low) return <span className="dim">—</span>;
  const p = Math.min(100, Math.max(0, ((price - low) / (high - low)) * 100));
  return (
    <span className="pf-range" title={`Menor e maior fechamento em 52 semanas: ${brl(low)} e ${brl(high)}`}>
      <span className="pf-range-bar"><i style={{ left: `${p}%` }} /></span>
      <small>{brl(low)} – {brl(high)}</small>
    </span>
  );
}

/**
 * Desempenho de cada ativo com dados de mercado (B3 via Yahoo Finance, CoinGecko e Banco Central),
 * comparado com o preço médio e a data informados pelo usuário. Atualiza a cada 60 s.
 */
export function Performance({ holdings, labelOf = (h) => kindLabel(h.kind), perf, state, cdi, ipca, onRefresh }: {
  holdings: Holding[]; labelOf?: (h: Holding) => string; perf: PerfResponse | null; state: "idle" | "loading" | "error"; cdi: number; ipca: number; onRefresh: () => void;
}) {
  const rv = holdings.filter((h) => isRV(h.kind));
  const [open, setOpen] = useState<string | null>(null);
  const cr = holdings.filter((h) => h.kind === "cripto");
  const rf = holdings.filter((h) => isRF(h.kind));
  const cdiNow = perf?.macro.cdi ? perf.macro.cdi.v / 100 : cdi;
  const ipcaNow = perf?.macro.ipca ? perf.macro.ipca.v / 100 : ipca;

  let invested = 0, current = 0;
  const rows = rv.map((h) => {
    const a = perf?.assets[h.name.toUpperCase()];
    const pos = a && h.qty ? a.price * h.qty : null;
    const cost = h.avgPrice && h.qty ? h.avgPrice * h.qty : null;
    if (pos != null && cost != null) { invested += cost; current += pos; }
    return { h, a, pos, cost, res: pos != null && cost != null ? pos - cost : null, resPct: a && h.avgPrice ? (a.price / h.avgPrice - 1) * 100 : null };
  });
  const crows = cr.map((h) => {
    const id = cryptoIdOf(h.name);
    const c = id ? perf?.crypto[id] : undefined;
    const pos = c && h.qty ? c.price * h.qty : null;
    const cost = h.avgPrice && h.qty ? h.avgPrice * h.qty : null;
    if (pos != null && cost != null) { invested += cost; current += pos; }
    return { h, id, c, pos, cost, res: pos != null && cost != null ? pos - cost : null, resPct: c && h.avgPrice ? (c.price / h.avgPrice - 1) * 100 : null };
  });
  const rrows = rf.map((h) => {
    const e = rfEstimate(h, cdiNow, ipcaNow);
    if (e && h.invested) { invested += h.invested; current += e.net; }
    return { h, e };
  });

  return (
    <div className="pf">
      <div className="pf-bar">
        <span className={`pf-status ${state}`} role="status">
          <i aria-hidden />{state === "loading" ? "Atualizando..." : state === "error" ? "Fonte indisponível; mostrando o último dado" : perf ? `Atualizado às ${hhmm(perf.asOf)} · renova a cada 60 s` : "Aguardando dados"}
        </span>
        <button type="button" className="ws-link" onClick={onRefresh} disabled={state === "loading"}>Atualizar agora</button>
        {invested > 0 && (
          <span className="pf-total">Resultado dos ativos com custo informado: <strong className={tone(current - invested)}>{brl(current - invested)} ({pct((current / invested - 1) * 100)})</strong></span>
        )}
      </div>

      {rows.length > 0 && (
        <>
          <h4 className="ws-sub">Bolsa: ações, FIIs, ETFs e BDRs</h4>
          <div className="ws-table-wrap" role="region" aria-label="Desempenho de bolsa" tabIndex={0}>
            <table className="ws-table pf-table">
              <thead><tr>
                <th scope="col">Ativo</th><th scope="col">Preço</th><th scope="col">Dia</th><th scope="col">1 mês</th><th scope="col">12 meses</th><th scope="col"><abbr title="Retorno total: variação do preço + proventos recebidos nos últimos 12 meses">Total 12m</abbr></th><th scope="col">No ano</th>
                <th scope="col"><abbr title="Dividend yield: proventos com data ex nos últimos 12 meses ÷ preço atual">DY 12m</abbr></th><th scope="col">Vol. anual</th><th scope="col">Faixa de 52 semanas</th><th scope="col">1 ano</th><th scope="col">Preço médio</th><th scope="col">Seu resultado</th>
              </tr></thead>
              <tbody>
                {rows.map(({ h, a, pos, res, resPct }) => (
                  <tr key={h.id}>
                    <th scope="row"><strong>{h.name.toUpperCase()}</strong><small className="dim">{labelOf(h)}{h.qty ? ` · ${h.qty} un.` : ""}</small></th>
                    {a ? (
                      <>
                        <td className="ws-num">{brl(a.price)}<small className="dim">{hhmm(a.time)}</small></td>
                        <td className={`ws-num ${tone(a.day)}`}>{pct(a.day)}</td>
                        <td className={`ws-num ${tone(a.m1)}`}>{pct(a.m1)}</td>
                        <td className={`ws-num ${tone(a.m12)}`}>{pct(a.m12)}</td>
                        <td className={`ws-num ${tone(a.tr12)}`} title={a.tr12 != null ? "Preço + proventos com data ex no período, sem reinvestir" : "Sem histórico de 12 meses ou de proventos na fonte"}>{pct(a.tr12)}</td>
                        <td className={`ws-num ${tone(a.ytd)}`}>{pct(a.ytd)}</td>
                        <td className="ws-num" title={a.div12 != null ? `R$ ${a.div12.toLocaleString("pt-BR", { maximumFractionDigits: 4 })} por ${h.kind === "fii" ? "cota" : "ação"} em 12 meses` : "Sem histórico de proventos na fonte"}>
                          {a.dy12 != null ? <>{pct(a.dy12, false)}{h.qty && a.div12 ? <small className="dim">{brl(a.div12 * h.qty)}/12m</small> : null}</> : "—"}
                        </td>
                        <td className="ws-num">{a.vol != null ? pct(a.vol, false) : "—"}</td>
                        <td><Range low={a.w52Low} high={a.w52High} price={a.price} /></td>
                        <td><Spark data={a.spark} /></td>
                      </>
                    ) : <td colSpan={10} className="dim">{state === "loading" ? "Buscando cotação..." : "Cotação indisponível para este código agora."}</td>}
                    <td className="ws-num">{h.avgPrice ? brl(h.avgPrice) : <span className="pf-ask">informe na tabela acima</span>}</td>
                    <td className={`ws-num ${tone(res)}`}>{res != null ? <>{brl(res)}<small>{pct(resPct)}{pos != null ? ` · posição ${brl(pos, 0)}` : ""}</small></> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ad-pick">
            <span>Ficha completa (indicadores, balanço, proventos e documentos):</span>
            {[...new Set(rv.map((h) => h.name.toUpperCase()))].map((t) => (
              <button key={t} type="button" className={`ad-chip${open === t ? " is-on" : ""}`} aria-expanded={open === t} aria-controls="ad-panel" onClick={() => setOpen(open === t ? null : t)}>{t}</button>
            ))}
          </div>
          {open && <div id="ad-panel"><AssetDossier key={open} symbol={open} qty={rv.filter((h) => h.name.toUpperCase() === open).reduce((a, h) => a + (h.qty ?? 0), 0) || null} /></div>}
          <p className="ws-src dim">Preços: B3 via Yahoo Finance, com atraso de até 15 minutos exigido pela bolsa para dados gratuitos. Retornos pelo preço de fechamento (ajustado por desdobramentos), sem contar proventos; a coluna Total 12m soma a variação do preço e os proventos com data ex no período, sem reinvestir, sobre o preço de 12 meses atrás. DY 12m: proventos com data ex nos últimos 12 meses ÷ preço atual (B3 via Yahoo Finance); embaixo, quanto sua quantidade teria recebido no período, bruto. É passado, não garante pagamentos futuros. Volatilidade: desvio-padrão dos retornos diários dos últimos 3 meses, anualizado.</p>
        </>
      )}

      {crows.length > 0 && (
        <>
          <h4 className="ws-sub">Criptoativos</h4>
          <div className="ws-table-wrap" role="region" aria-label="Desempenho de criptoativos" tabIndex={0}>
            <table className="ws-table pf-table">
              <thead><tr><th scope="col">Ativo</th><th scope="col">Preço</th><th scope="col">24 h</th><th scope="col">Quantidade</th><th scope="col">Posição</th><th scope="col">Preço médio</th><th scope="col">Seu resultado</th></tr></thead>
              <tbody>
                {crows.map(({ h, id, c, pos, res, resPct }) => (
                  <tr key={h.id}>
                    <th scope="row"><strong>{h.name.toUpperCase()}</strong><small className="dim">{id ?? "símbolo não reconhecido"}</small></th>
                    <td className="ws-num">{c ? <>{brl(c.price)}<small className="dim">{hhmm(c.time)}</small></> : "—"}</td>
                    <td className={`ws-num ${tone(c?.day)}`}>{pct(c?.day)}</td>
                    <td className="ws-num">{h.qty != null ? h.qty.toLocaleString("pt-BR", { maximumFractionDigits: 8 }) : <span className="pf-ask">informe</span>}</td>
                    <td className="ws-num">{pos != null ? brl(pos) : "—"}</td>
                    <td className="ws-num">{h.avgPrice ? brl(h.avgPrice) : <span className="pf-ask">informe</span>}</td>
                    <td className={`ws-num ${tone(res)}`}>{res != null ? <>{brl(res)}<small>{pct(resPct)}</small></> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ws-src dim">Preços em reais: CoinGecko (agregado de corretoras globais), atualizados a cada minuto.</p>
        </>
      )}

      {rrows.length > 0 && (
        <>
          <h4 className="ws-sub">Renda fixa: estimativa de hoje</h4>
          <div className="ws-table-wrap" role="region" aria-label="Estimativa da renda fixa" tabIndex={0}>
            <table className="ws-table pf-table">
              <thead><tr><th scope="col">Título</th><th scope="col">Taxa</th><th scope="col">Aplicado</th><th scope="col">Dias</th><th scope="col">Bruto estimado</th><th scope="col">IR hoje</th><th scope="col">Líquido estimado</th><th scope="col">Vencimento</th></tr></thead>
              <tbody>
                {rrows.map(({ h, e }) => (
                  <tr key={h.id}>
                    <th scope="row"><strong>{h.name}</strong><small className="dim">{kindLabel(h.kind)}{h.issuer ? ` · ${h.issuer}` : ""}</small></th>
                    <td>{h.kind === "poupanca" ? "Regra da poupança" : h.indexer ? rateLabel(h) : <span className="pf-ask">informe</span>}</td>
                    <td className="ws-num">{h.invested ? <>{brl(h.invested)}<small className="dim">{h.buyDate ? fmtDate(h.buyDate) : "sem data"}</small></> : <span className="pf-ask">informe valor e data</span>}</td>
                    {e ? (
                      <>
                        <td className="ws-num">{e.days}</td>
                        <td className="ws-num">{brl(e.gross)}</td>
                        <td className="ws-num">{taxFree(h) ? "isento" : `${(e.irRate * 100).toFixed(1).replace(".", ",")}%`}</td>
                        <td className={`ws-num ${tone(e.ret)}`}>{brl(e.net)}<small>{pct(e.ret)}</small></td>
                      </>
                    ) : <td colSpan={4} className="dim">Informe indexador, taxa, valor aplicado e data para estimar.</td>}
                    <td className="ws-num">{h.maturity ? <>{fmtDate(h.maturity)}<small className="dim">{e?.toMaturity != null ? (e.toMaturity >= 0 ? `em ${e.toMaturity} dias` : "vencido") : ""}</small></> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ws-src dim">
            Estimativa com CDI de {pct(cdiNow * 100, false)} a.a.{perf?.macro.cdi ? ` (Banco Central, ${perf.macro.cdi.ref})` : ""} e IPCA de {pct(ipcaNow * 100, false)} em 12 meses
            {perf?.macro.ipca ? ` (IBGE via Banco Central, ${perf.macro.ipca.ref})` : ""} aplicados a todo o período, com IR pela tabela regressiva atual. O valor real
            depende do CDI e do IPCA efetivos de cada dia e, em prefixados e IPCA+, da marcação a mercado: confira o extrato da sua instituição.
          </p>
        </>
      )}
    </div>
  );
}
