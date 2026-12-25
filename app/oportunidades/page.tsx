import type { Metadata } from "next";
import { RADAR } from "@/content/radar";
import { compareFixedIncome, FALLBACK_RATES } from "@/lib/finance";
import { fmtBRL, fmtDateTime, fmtPct, fmtQuote, trendClass } from "@/lib/format";
import { getCryptoQuotes, getDailyCloses, getMacroIndicators, getQuotes, type Quote } from "@/lib/market";
import { getFundamentals } from "@/lib/fundamentals";
import { scoreFii, scoreStock, type Cell } from "@/lib/fundamentals-score";
import { getTesouroBonds } from "@/lib/tesouro";
import { PageCinema } from "@/components/fx/PageCinema";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Radar Monixing",
  description: "Renda fixa comparada com o CDI do dia, ações, FIIs e criptos acompanhados pela Monixing, com cotações ao vivo.",
};

function Unavailable({ msg }: { msg: string }) {
  return <p className="notice">Dados indisponíveis no momento: {msg}</p>;
}

type Hist = Record<string, { m12: number | null; vol: number | null; dd: number | null }>;

/** Retorno de 12 meses, volatilidade anualizada (63 pregões) e queda desde a máxima de 52 semanas. */
function histStats(closes: Array<{ t: number; c: number }>): Hist[string] {
  if (closes.length < 30) return { m12: null, vol: null, dd: null };
  const last = closes.at(-1)!.c;
  const base = closes.find((k) => k.t >= Date.now() - 365 * 86400e3) ?? closes[0];
  const tail = closes.slice(-64);
  const r = tail.slice(1).map((k, i) => Math.log(k.c / tail[i].c));
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  const vol = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(252) * 100;
  const peak = Math.max(...closes.map((k) => k.c));
  return { m12: closes.length > 200 ? (last / base.c - 1) * 100 : null, vol, dd: (last / peak - 1) * 100 };
}

function Dot({ c }: { c?: Cell }) {
  if (!c) return <td className="num dim">—</td>;
  return <td className={`num sc sc-${c.dot}`} title={c.why}><i aria-hidden />{c.value}</td>;
}

function ScoreTable({ rows, meta, metaLabel, hist, kind, fund, cdi }: {
  rows: Quote[]; meta: Record<string, string>; metaLabel: string; hist: Hist; kind: "acao" | "fii";
  fund: Awaited<ReturnType<typeof getFundamentals>>; cdi: number;
}) {
  const cols = kind === "acao" ? ["pl", "pvp", "dy", "roe", "mLiq", "dlEbit"] : ["pvp", "dy", "cover", "vac", "liq"];
  const heads = kind === "acao" ? ["P/L", "P/VP", "DY", "ROE", "Marg. líq.", "Dív.líq./EBIT"] : ["P/VP", "DY", "FFO/div.", "Vacância", "Liquidez"];
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={`Painel técnico por ${metaLabel.toLowerCase()}`}>
      <table className="score-table">
        <thead>
          <tr>
            <th>Ativo</th><th>{metaLabel}</th><th className="num">Cotação</th><th className="num">Dia</th><th className="num">12 meses</th>
            <th className="num">Vol. anual</th><th className="num">Da máx. 52s</th>
            {heads.map((h) => <th key={h} className="num">{h}</th>)}<th className="num">Critérios</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((q) => {
            const h = hist[q.symbol];
            const sc = kind === "acao" ? (fund.stocks[q.symbol] ? scoreStock(fund.stocks[q.symbol]) : null) : (fund.fiis[q.symbol] ? scoreFii(fund.fiis[q.symbol], cdi) : null);
            const byKey = Object.fromEntries((sc?.cells ?? []).map((c) => [c.key, c]));
            return (
              <tr key={q.symbol}>
                <td><strong>{q.symbol}</strong><div className="dim">{q.name ?? ""}</div></td>
                <td className="muted">{meta[q.symbol] ?? "—"}</td>
                <td className="num">{fmtQuote(q.price)}</td>
                <td className={`num ${trendClass(q.changePercent)}`}>{fmtPct(q.changePercent, true)}</td>
                <td className={`num ${trendClass(h?.m12 ?? null)}`}>{h?.m12 != null ? fmtPct(h.m12, true) : "—"}</td>
                <td className="num">{h?.vol != null ? fmtPct(h.vol) : "—"}</td>
                <td className={`num ${trendClass(h?.dd ?? null)}`}>{h?.dd != null ? fmtPct(h.dd, true) : "—"}</td>
                {cols.map((k) => <Dot key={k} c={byKey[k]} />)}
                <td className="num">{sc ? <span className={`as-verdict is-${sc.verdict}`}>{sc.good}+ · {sc.bad}−</span> : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function OportunidadesPage() {
  const [macro, stocks, fiis, crypto, tesouro] = await Promise.all([
    getMacroIndicators(),
    getQuotes(RADAR.acoes.map((a) => a.ticker)),
    getQuotes(RADAR.fiis.map((f) => f.ticker)),
    getCryptoQuotes(RADAR.cripto.map((c) => c.id)),
    getTesouroBonds(),
  ]);
  const radarTickers = [...RADAR.acoes.map((a) => a.ticker), ...RADAR.fiis.map((f) => f.ticker)];
  const [fund, closes] = await Promise.all([getFundamentals(radarTickers), Promise.all(radarTickers.map((t) => getDailyCloses(t)))]);
  const hist: Hist = Object.fromEntries(radarTickers.map((t, i) => [t, closes[i] ? histStats(closes[i]!.closes) : { m12: null, vol: null, dd: null }]));
  const fundSrc = fund.sources.filter((x) => x.ok).map((x) => x.label).join(", ");

  const cdi = macro.cdi.ok ? macro.cdi.data.value / 100 : null;
  const ipca = macro.ipca12m.ok ? macro.ipca12m.data.value / 100 : null;
  const AMOUNT = 10000;
  // Tesouro Selic rende a Selic efetiva (que anda colada no CDI) mais o prêmio de compra do título.
  const tdSelic = tesouro.ok
    ? [...tesouro.data.bonds].filter((b) => b.indexer === "Selic").sort((a, b) => a.maturity.localeCompare(b.maturity))[0]
    : undefined;
  const horizons = [
    { days: 365, label: "1 ano" },
    { days: 730, label: "2 anos" },
  ];
  const fixed = cdi === null ? null : horizons.map((h) => ({
    ...h,
    cmp: compareFixedIncome(AMOUNT, h.days, RADAR.rendaFixa.map((r) => ({ name: r.nome, kind: r.tipo, rate: r.taxa, taxExempt: r.isento, taxRate: "ir" in r ? r.ir : undefined, spread: r.nome === "Tesouro Selic" && tdSelic ? tdSelic.buyRate / 100 : 0 })), { cdi, ipca }),
  }));
  const notes = Object.fromEntries(RADAR.rendaFixa.map((r) => [r.nome, r.nota]));

  return (
    <>
      <section className="page-head fx-head scene-head">
        <PageCinema name="radar-classes" />
        <div className="container">
          <span className="eyebrow">Radar Monixing</span>
          <h1>Ativos que acompanhamos em renda fixa, ações, FIIs e cripto</h1>
          <p className="lead">
            Dados ao vivo dos ativos e estruturas que acompanhamos. Use como ponto de partida para estudo - estar no radar
            não é recomendação de compra, e variação de preço não é sinal de oportunidade por si só.
          </p>
        </div>
      </section>

      <section className="section-tight" id="renda-fixa">
        <div className="container">
          <h2>Renda fixa: quanto rende R$ 10 mil hoje</h2>
          <p className="muted">
            Estruturas comuns de mercado calculadas com o CDI e o IPCA oficiais do Banco Central
            {macro.cdi.ok && ` (CDI ${fmtPct(macro.cdi.data.value)} a.a., ref. ${macro.cdi.data.referenceDate})`}.
            As taxas de cada emissor variam: compare a oferta real com esta régua.
          </p>
          {!fixed ? (
            <Unavailable msg={!macro.cdi.ok ? macro.cdi.error : "CDI"} />
          ) : (
            <div className="grid grid-2">
              {fixed.map((f) => (
                <div key={f.days}>
                  <h3>Prazo de {f.label}</h3>
                  <div className="table-wrap" tabIndex={0} role="region" aria-label={`Renda fixa, prazo de ${f.label}`}>
                    <table>
                      <thead><tr><th>Aplicação</th><th className="num">Bruto</th><th className="num">IR</th><th className="num">Líquido</th><th className="num">Líq. a.a.</th><th className="num">Real a.a.</th></tr></thead>
                      <tbody>
                        {f.cmp.results.map((r) => (
                          <tr key={r.name}>
                            <td><strong>{r.name}</strong><div className="dim">{notes[r.name]}</div></td>
                            <td className="num">{fmtBRL(r.grossValue)}</td>
                            <td className="num">{fmtBRL(r.tax)}</td>
                            <td className="num">{fmtBRL(r.netValue)}</td>
                            <td className="num">{fmtPct(r.netAnnualRate * 100)}</td>
                            <td className="num">{r.realNetAnnualRate === null ? "—" : fmtPct(r.realNetAnnualRate * 100)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              <details className="dim" style={{ gridColumn: "1 / -1" }}>
                <summary style={{ cursor: "pointer" }}>Premissas do cálculo</summary>
                <ul style={{ paddingLeft: "1.2em" }}>{fixed[0].cmp.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
              </details>
            </div>
          )}
        </div>
      </section>

      <section className="section-tight" id="acoes">
        <div className="container">
          <h2>Ações no radar</h2>
          {stocks.ok ? (
            <>
              <ScoreTable kind="acao" fund={fund} hist={hist} cdi={cdi ?? FALLBACK_RATES.cdi / 100} rows={stocks.data.quotes} meta={Object.fromEntries(RADAR.acoes.map((a) => [a.ticker, a.setor]))} metaLabel="Setor" />
              <p className="dim" style={{ marginTop: 8 }}>
                Fonte: {stocks.source} · atualizado em {fmtDateTime(stocks.fetchedAt)}
                {stocks.data.missing.length > 0 && ` · indisponível: ${stocks.data.missing.join(", ")}`}. Histórico: B3 via Yahoo Finance. Fundamentos: {fundSrc || "indisponíveis agora"}.
                Verde, amarelo e vermelho seguem critérios fixos de leitura (passe o mouse sobre o valor); a coluna Critérios soma os bons (+) e ruins (−) de todos os indicadores. Veja os <a href="/indicadores#acoes">indicadores</a>.
              </p>
            </>
          ) : <Unavailable msg={stocks.error} />}
        </div>
      </section>

      <section className="section-tight" id="fiis">
        <div className="container">
          <h2>FIIs no radar</h2>
          {fiis.ok ? (
            <>
              <ScoreTable kind="fii" fund={fund} hist={hist} cdi={cdi ?? FALLBACK_RATES.cdi / 100} rows={fiis.data.quotes} meta={Object.fromEntries(RADAR.fiis.map((f) => [f.ticker, f.segmento]))} metaLabel="Segmento" />
              <p className="dim" style={{ marginTop: 8 }}>
                Fonte: {fiis.source} · atualizado em {fmtDateTime(fiis.fetchedAt)}
                {fiis.data.missing.length > 0 && ` · indisponível: ${fiis.data.missing.join(", ")}`}. Fundamentos: {fundSrc || "indisponíveis agora"}. FFO/div. mostra se o fundo gera o caixa que distribui. Veja os <a href="/indicadores#fiis">indicadores de FIIs</a>.
              </p>
            </>
          ) : <Unavailable msg={fiis.error} />}
        </div>
      </section>

      <section className="section-tight" id="cripto">
        <div className="container">
          <h2>Cripto</h2>
          {crypto.ok ? (
            <>
              <div className="grid grid-3">
                {crypto.data.quotes.map((c) => {
                  const meta = RADAR.cripto.find((r) => r.id === c.id);
                  return (
                    <div key={c.id} className="stat">
                      <div className="stat-label">{meta?.nome ?? c.id} ({meta?.simbolo})</div>
                      <div className="stat-value" style={{ fontSize: "1.5rem" }}>{fmtQuote(c.priceBrl)}</div>
                      <div className="stat-foot"><span className={trendClass(c.change24h)}>{fmtPct(c.change24h, true)} em 24h</span> · valor de mercado {fmtBRL(c.marketCapBrl)}</div>
                    </div>
                  );
                })}
              </div>
              <p className="dim" style={{ marginTop: 8 }}>Fonte: {crypto.source} · atualizado em {fmtDateTime(crypto.fetchedAt)}. Criptoativos são muito voláteis: mantenha uma fatia pequena da carteira.</p>
            </>
          ) : <Unavailable msg={crypto.error} />}
        </div>
      </section>

      <section className="section-tight">
        <div className="container"><p className="notice notice-info">
          Conteúdo educacional. As listas acima são ativos acompanhados pela Monixing para estudo e não constituem
          recomendação de investimento. Cotações podem ter atraso.
        </p></div>
      </section>
    </>
  );
}
