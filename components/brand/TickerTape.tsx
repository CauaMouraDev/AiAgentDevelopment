import { RADAR } from "@/content/radar";
import { LiveClock } from "./LiveClock";
import { getCryptoSparks, getLiveQuotes, getMacroIndicators, getQuotes, getSpotDollar } from "@/lib/market";
import { MotionToggle } from "./MotionToggle";
import { fmtBRL, fmtBRLCompact, fmtNum, fmtPct } from "@/lib/format";

type Item = { label: string; value: string; change?: number | null };

/** Faixa de cotações ao vivo (BCB, Yahoo Finance, CoinGecko). Só mostra dados que vieram das fontes. */
export async function TickerTape() {
  const [macro, stocks, crypto, usd, idx] = await Promise.all([
    getMacroIndicators(),
    getQuotes([...RADAR.acoes.map((a) => a.ticker), ...RADAR.fiis.map((f) => f.ticker)]).catch(() => null),
    // Mesma consulta do cartão de cripto do painel: preço e variação batem entre a faixa e o cartão.
    getCryptoSparks(RADAR.cripto.map((c) => c.id)).catch(() => null),
    getSpotDollar().catch(() => null),
    getLiveQuotes(["^BVSP", "EURBRL=X"]).catch(() => null),
  ]);

  const items: Item[] = [];
  if (macro.selic.ok) items.push({ label: "SELIC", value: fmtPct(macro.selic.data.value) });
  if (macro.cdi.ok) items.push({ label: "CDI", value: fmtPct(macro.cdi.data.value) });
  if (macro.ipca12m.ok) items.push({ label: "IPCA 12M", value: fmtPct(macro.ipca12m.data.value) });
  if (usd?.ok) items.push({ label: "USD/BRL", value: fmtBRL(usd.data.price, 4), change: usd.data.changePercent });
  const eur = idx?.["EURBRL=X"];
  if (eur) items.push({ label: "EUR/BRL", value: fmtBRL(eur.price, 4), change: eur.changePercent });
  const ibov = idx?.["^BVSP"];
  if (ibov) items.push({ label: "IBOV", value: `${fmtNum(ibov.price, 0)} pts`, change: ibov.changePercent });
  if (stocks?.ok) {
    for (const q of stocks.data.quotes) {
      if (q.price == null) continue;
      items.push({ label: q.symbol, value: fmtBRL(q.price), change: q.changePercent });
    }
  }
  if (crypto?.ok) {
    for (const q of crypto.data) {
      const sym = RADAR.cripto.find((c) => c.id === q.id)?.simbolo ?? q.symbol;
      items.push({ label: sym, value: fmtBRLCompact(q.price), change: q.change24h });
    }
  }
  if (items.length === 0) return null;

  const row = (hidden: boolean) => (
    <ul className="tape-row" aria-hidden={hidden || undefined}>
      {items.map((it, i) => (
        <li key={i}>
          <span className="tape-k">{it.label}</span>
          <span className="tape-v">{it.value}</span>
          {it.change != null && (
            <span className={it.change >= 0 ? "up" : "down"}>
              {it.change >= 0 ? "▲" : "▼"} {fmtNum(Math.abs(it.change))}%
            </span>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="tape" role="region" aria-label="Cotações e indicadores">
      <span className="tape-live" title="Horário de Brasília. Câmbio e cripto atualizam a cada minuto; ações e Ibovespa têm o atraso de 15 minutos que a B3 exige para dados gratuitos.">
        <i /> <LiveClock />
      </span>
      <MotionToggle />
      <div className="tape-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
