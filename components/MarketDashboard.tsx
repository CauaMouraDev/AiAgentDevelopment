import Link from "next/link";
import { RADAR } from "@/content/radar";
import { Seta } from "@/components/brand/Icons";
import { fmtBRL, fmtDateTime, fmtNum, fmtPct, fmtQuote } from "@/lib/format";
import { getCryptoSparks, getDollarSeries, getListedAssets, getMacroIndicators, getPoupanca, getSpotDollar } from "@/lib/market";
import { getTesouroBonds, tesouroSource } from "@/lib/tesouro";

/* ---------- peças gráficas ---------- */

function Sparkline({ values, up, id, h = 56 }: { values: number[]; up: boolean; id: string; h?: number }) {
  const w = 220;
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 4 - ((v - min) / span) * (h - 8)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const color = up ? "var(--good)" : "var(--bad)";
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`sg-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w} ${h} L0 ${h} Z`} fill={`url(#sg-${id})`} />
      <path className="draw" pathLength={1} d={line} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Medidor semicircular de 0 a 12% a.a. */
function Gauge({ value }: { value: number }) {
  const max = 12;
  const t = Math.max(0, Math.min(1, value / max));
  const a = Math.PI * (1 - t);
  const r = 70;
  const cx = 90, cy = 86;
  const x = cx + r * Math.cos(a), y = cy - r * Math.sin(a);
  return (
    <svg className="gauge" viewBox="0 0 180 100" aria-hidden>
      <defs>
        <linearGradient id="gauge-g" x1="0" x2="1">
          <stop offset="0" stopColor="#0ea5e9" />
          <stop offset="1" stopColor="#7dd3fc" />
        </linearGradient>
      </defs>
      <path d={`M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="rgba(159,176,201,0.16)" strokeWidth="12" strokeLinecap="round" />
      <path className="draw" pathLength={1} d={`M${cx - r} ${cy} A${r} ${r} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`} fill="none" stroke="url(#gauge-g)" strokeWidth="12" strokeLinecap="round" />
      <circle className="gauge-knob" cx={x} cy={y} r="7" fill="#e6fbff" stroke="#0ea5e9" strokeWidth="3" />
      {[0, 3, 6, 9, 12].map((v) => {
        const aa = Math.PI * (1 - v / max);
        return <text key={v} x={cx + (r - 22) * Math.cos(aa)} y={cy - (r - 22) * Math.sin(aa) + 4} textAnchor="middle" className="gauge-tick">{v}%</text>;
      })}
    </svg>
  );
}

function Widget({ title, source, className = "", children }: { title: string; source?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`wg card ${className}`} aria-label={title}>
      <header className="wg-head"><h3>{title}</h3></header>
      <div className="wg-body">{children}</div>
      {source && <footer className="wg-src">{source}</footer>}
    </section>
  );
}

const Unavailable = ({ msg }: { msg: string }) => <p className="dim">Dado indisponível agora ({msg}).</p>;

/* ---------- painel ---------- */

export async function MarketDashboard() {
  const [macro, poup, dollar, listed, crypto, tesouro, spot] = await Promise.all([
    getMacroIndicators(),
    getPoupanca(),
    getDollarSeries(),
    getListedAssets(),
    getCryptoSparks(RADAR.cripto.map((c) => c.id)),
    getTesouroBonds(),
    getSpotDollar(),
  ]);

  // Juro real ex-post: Selic meta descontada do IPCA de 12 meses
  const real =
    macro.selic.ok && macro.ipca12m.ok ? ((1 + macro.selic.data.value / 100) / (1 + macro.ipca12m.data.value / 100) - 1) * 100 : null;

  // Ações: amplitude e maiores variações (só papéis com liquidez)
  // A lista é completa (inclui papéis sem negócios): o termômetro usa as 300 ações mais negociadas
  const stocks = listed.ok
    ? listed.data.filter((a) => a.assetClass === "Ações" && a.changePercent != null && (a.volume ?? 0) > 0).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).slice(0, 300)
    : [];
  const upN = stocks.filter((a) => a.changePercent! > 0).length;
  const downN = stocks.filter((a) => a.changePercent! < 0).length;
  const flatN = stocks.length - upN - downN;
  const liquid = stocks.filter((a) => (a.volume ?? 0) >= 500_000);
  const gainers = [...liquid].sort((a, b) => b.changePercent! - a.changePercent!).slice(0, 8);
  const losers = [...liquid].sort((a, b) => a.changePercent! - b.changePercent!).slice(0, 8);

  // Taxas comparadas (% a.a.)
  const rates = [
    macro.selic.ok && { k: "Selic", v: macro.selic.data.value },
    macro.cdi.ok && { k: "CDI", v: macro.cdi.data.value },
    poup.ok && { k: "Poupança", v: poup.data.annualized },
    macro.ipca12m.ok && { k: "IPCA 12m", v: macro.ipca12m.data.value },
  ].filter(Boolean) as Array<{ k: string; v: number }>;
  const maxRate = Math.max(...rates.map((r) => r.v), 1);

  // Tesouro: maior taxa de compra por indexador
  const best = (pred: (name: string) => boolean) =>
    tesouro.ok ? [...tesouro.data.bonds].filter((b) => pred(b.name)).sort((a, b) => Number(b.live) - Number(a.live) || b.buyRate - a.buyRate)[0] : undefined;
  const tBonds = [
    { label: "IPCA+", b: best((n) => /^Tesouro IPCA\+ \d{4}$/.test(n)), fmt: (r: number) => `IPCA + ${fmtNum(r)}%` },
    { label: "Prefixado", b: best((n) => /^Tesouro Prefixado \d{4}$/.test(n)), fmt: (r: number) => `${fmtNum(r)}% a.a.` },
    { label: "Selic", b: best((n) => /^Tesouro Selic/.test(n)), fmt: (r: number) => `Selic + ${fmtNum(r)}%` },
  ];

  const dVals = dollar.ok ? dollar.data.map((p) => p.value) : [];
  const dLast = dVals.at(-1);
  const dFirst = dVals[0];
  const dChg = dLast && dFirst ? (dLast / dFirst - 1) * 100 : null;

  return (
    <div className="dash">
      <Widget title="Juro real" className="w-gauge" source={macro.selic.ok && macro.ipca12m.ok ? `Selic ${macro.selic.data.referenceDate} e IPCA 12m ${macro.ipca12m.data.referenceDate} · BCB` : undefined}>
        {real == null ? (
          <Unavailable msg="Selic ou IPCA" />
        ) : (
          <>
            <Gauge value={real} />
            <div className="gauge-value">{fmtPct(real)}<small> a.a.</small></div>
            <p className="dim">Selic descontada da inflação dos últimos 12 meses. Quanto maior, mais a renda fixa rende acima do IPCA.</p>
          </>
        )}
      </Widget>

      <Widget title="Dólar comercial" className="w-dollar" source={spot.ok ? `USD/BRL à vista · Yahoo Finance · ${fmtDateTime(spot.data.time)}${spot.data.ptax ? ` · PTAX ${spot.data.ptax.kind.toLowerCase()} (BCB) ${fmtNum(spot.data.ptax.value, 4)} às ${spot.data.ptax.time.slice(11, 16)}` : ""}` : dollar.ok ? `PTAX venda · BCB · ${dollar.data.at(-1)!.date}` : undefined}>
        {!dollar.ok || !dLast ? (
          <Unavailable msg={dollar.ok ? "sem dados" : dollar.error} />
        ) : (
          <>
            <div className="w-big">{fmtBRL(spot.ok ? spot.data.price : dLast, 4)}</div>
            {spot.ok && spot.data.changePercent != null && <div className={spot.data.changePercent >= 0 ? "up" : "down"}>{fmtPct(spot.data.changePercent, true)} hoje</div>}
            <div className="dim">{fmtPct(dChg, true)} em {dVals.length} pregões</div>
            <Sparkline values={dVals} up={dChg! < 0} id="usd" />
            <p className="dim">Verde quando o real se valoriza. Cotação à vista atualizada a cada minuto; PTAX é a taxa oficial do BCB.</p>
          </>
        )}
      </Widget>

      <Widget title="Termômetro da bolsa" className="w-breadth" source={listed.ok ? `${stocks.length} ações mais negociadas · brapi · ${fmtDateTime(listed.fetchedAt)}` : undefined}>
        {!stocks.length ? (
          <Unavailable msg="lista de ações" />
        ) : (
          <>
            <div className="breadth-nums">
              <div><span className="w-big up">{upN}</span><span className="dim">em alta</span></div>
              <div><span className="w-big">{flatN}</span><span className="dim">estáveis</span></div>
              <div><span className="w-big down">{downN}</span><span className="dim">em queda</span></div>
            </div>
            <div className="breadth-bar" role="img" aria-label={`${upN} ações em alta, ${flatN} estáveis e ${downN} em queda`}>
              <i className="b-up" style={{ flexGrow: upN }} />
              <i className="b-flat" style={{ flexGrow: flatN }} />
              <i className="b-down" style={{ flexGrow: downN }} />
            </div>
            <div className="movers">
              <div>
                <h4>Maiores altas</h4>
                <ol>{gainers.map((a) => <li key={a.symbol}><span>{a.symbol}</span><span className="up">{fmtPct(a.changePercent, true)}</span></li>)}</ol>
              </div>
              <div>
                <h4>Maiores quedas</h4>
                <ol>{losers.map((a) => <li key={a.symbol}><span>{a.symbol}</span><span className="down">{fmtPct(a.changePercent, true)}</span></li>)}</ol>
              </div>
            </div>
            <p className="dim">Entre ações com mais de 500 mil papéis negociados. Variação de preço não é recomendação.</p>
          </>
        )}
      </Widget>

      <Widget title="Quanto rende cada taxa" className="w-rates" source="Banco Central do Brasil · % ao ano">
        {!rates.length ? (
          <Unavailable msg="BCB" />
        ) : (
          <ul className="rate-bars">
            {rates.map((r) => (
              <li key={r.k}>
                <span>{r.k}</span>
                <span className="rate-track"><i style={{ width: `${(r.v / maxRate) * 100}%` }} className={r.k === "IPCA 12m" ? "is-ipca" : r.k === "Poupança" ? "is-poup" : ""} /></span>
                <strong>{fmtPct(r.v)}</strong>
              </li>
            ))}
          </ul>
        )}
      </Widget>

      <Widget title="Cripto · 7 dias" className="w-crypto" source={crypto.ok ? `CoinGecko · preço em R$; gráfico de 7 dias em US$ · ${fmtDateTime(crypto.fetchedAt)}` : undefined}>
        {!crypto.ok ? (
          <Unavailable msg={crypto.error} />
        ) : (
          <ul className="crypto-list">
            {crypto.data.map((c) => {
              const up = c.spark.length > 1 ? c.spark.at(-1)! >= c.spark[0] : (c.change24h ?? 0) >= 0;
              return (
                <li key={c.id}>
                  <div><strong>{c.symbol}</strong><span className="dim">{c.name}</span></div>
                  <Sparkline values={c.spark} up={up} id={c.id} h={36} />
                  <div className="num"><span>{fmtQuote(c.price)}</span><span className={(c.change24h ?? 0) >= 0 ? "up" : "down"}>{fmtPct(c.change24h, true)} 24h</span></div>
                </li>
              );
            })}
          </ul>
        )}
      </Widget>

      <Widget title="Tesouro Direto hoje" className="w-tesouro" source={tesouro.ok ? tesouroSource(tesouro.data) : undefined}>
        {!tesouro.ok ? (
          <Unavailable msg={tesouro.error} />
        ) : (
          <>
            <ul className="tesouro-list">
              {tBonds.map(({ label, b, fmt }) => (
                <li key={label}>
                  <span className="tag">{label}</span>
                  {b ? (<><span>{b.name}{!b.live && <small className="dim"> · último fechamento ({b.asOf.slice(0, 10).split("-").reverse().slice(0, 2).join("/")}), fora da vitrine agora</small>}</span><strong>{fmt(b.buyRate)}</strong></>) : <span className="dim">indisponível</span>}
                </li>
              ))}
            </ul>
            <p className="dim">Maior taxa de compra de cada tipo. Taxa alta não é recomendação: títulos longos oscilam até o vencimento.{" "}
              <Link href="/investimentos#renda-fixa">Comparar todos <Seta /></Link></p>
          </>
        )}
      </Widget>
    </div>
  );
}
