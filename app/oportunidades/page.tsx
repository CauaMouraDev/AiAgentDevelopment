import type { Metadata } from "next";
import { RADAR } from "@/content/radar";
import { compareFixedIncome } from "@/lib/finance";
import { fmtBRL, fmtBRLCompact, fmtDateTime, fmtNum, fmtPct, trendClass } from "@/lib/format";
import { getCryptoQuotes, getMacroIndicators, getQuotes, type Quote } from "@/lib/market";
import { getTesouroBonds } from "@/lib/tesouro";
import { PageFx } from "@/components/fx/PageFx";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Radar Monixing",
  description: "Renda fixa comparada com o CDI do dia, ações, FIIs e criptos acompanhados pela Monixing, com cotações ao vivo.",
};

function Unavailable({ msg }: { msg: string }) {
  return <p className="notice">Dados indisponíveis no momento: {msg}</p>;
}

function QuoteTable({ rows, meta, metaLabel }: { rows: Quote[]; meta: Record<string, string>; metaLabel: string }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={`Cotações por ${metaLabel.toLowerCase()}`}>
      <table>
        <thead>
          <tr>
            <th>Ativo</th><th>{metaLabel}</th><th className="num">Cotação</th><th className="num">Dia</th>
            <th className="num">P/L</th><th className="num">Mín. 52s</th><th className="num">Máx. 52s</th><th className="num">Valor de mercado</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((q) => (
            <tr key={q.symbol}>
              <td><strong>{q.symbol}</strong><div className="dim">{q.name ?? ""}</div></td>
              <td className="muted">{meta[q.symbol] ?? "—"}</td>
              <td className="num">{fmtBRL(q.price)}</td>
              <td className={`num ${trendClass(q.changePercent)}`}>{fmtPct(q.changePercent, true)}</td>
              <td className="num">{q.priceEarnings !== null && q.priceEarnings > 0 ? fmtNum(q.priceEarnings) : "—"}</td>
              <td className="num">{fmtBRL(q.fiftyTwoWeekLow)}</td>
              <td className="num">{fmtBRL(q.fiftyTwoWeekHigh)}</td>
              <td className="num">{fmtBRLCompact(q.marketCap)}</td>
            </tr>
          ))}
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
    cmp: compareFixedIncome(AMOUNT, h.days, RADAR.rendaFixa.map((r) => ({ name: r.nome, kind: r.tipo, rate: r.taxa, taxExempt: r.isento, spread: r.nome === "Tesouro Selic" && tdSelic ? tdSelic.buyRate / 100 : 0 })), { cdi, ipca }),
  }));
  const notes = Object.fromEntries(RADAR.rendaFixa.map((r) => [r.nome, r.nota]));

  return (
    <>
      <section className="page-head fx-head">
        <PageFx variant="curve" />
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
              <QuoteTable rows={stocks.data.quotes} meta={Object.fromEntries(RADAR.acoes.map((a) => [a.ticker, a.setor]))} metaLabel="Setor" />
              <p className="dim" style={{ marginTop: 8 }}>
                Fonte: {stocks.source} · atualizado em {fmtDateTime(stocks.fetchedAt)}
                {stocks.data.missing.length > 0 && ` · indisponível: ${stocks.data.missing.join(", ")}`}. P/L é só um ponto de partida: veja os <a href="/indicadores#acoes">indicadores</a>.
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
              <QuoteTable rows={fiis.data.quotes} meta={Object.fromEntries(RADAR.fiis.map((f) => [f.ticker, f.segmento]))} metaLabel="Segmento" />
              <p className="dim" style={{ marginTop: 8 }}>
                Fonte: {fiis.source} · atualizado em {fmtDateTime(fiis.fetchedAt)}
                {fiis.data.missing.length > 0 && ` · indisponível: ${fiis.data.missing.join(", ")}`}. Para FIIs, P/VP, DY e vacância dizem mais que o P/L: veja os <a href="/indicadores#fiis">indicadores de FIIs</a>.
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
                      <div className="stat-value" style={{ fontSize: "1.5rem" }}>{fmtBRL(c.priceBrl)}</div>
                      <div className="stat-foot"><span className={trendClass(c.change24h)}>{fmtPct(c.change24h, true)} em 24h</span> · valor de mercado {fmtBRLCompact(c.marketCapBrl)}</div>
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
