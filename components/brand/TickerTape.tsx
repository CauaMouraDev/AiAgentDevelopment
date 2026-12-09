import { RADAR } from "@/content/radar";
import { LiveClock } from "./LiveClock";
import { getCryptoSparks, getMacroIndicators, getQuotes } from "@/lib/market";
import { MotionToggle } from "./MotionToggle";
import { fmtBRL, fmtBRLCompact, fmtNum, fmtPct } from "@/lib/format";

type Item = { label: string; value: string; change?: number | null };

/** Faixa de cotações ao vivo (BCB, brapi, CoinGecko). Só mostra dados que vieram das fontes. */
export async function TickerTape() {
  const [macro, stocks, crypto] = await Promise.all([
    getMacroIndicators(),
    getQuotes([...RADAR.acoes.map((a) => a.ticker), ...RADAR.fiis.map((f) => f.ticker)]).catch(() => null),
    // Mesma consulta do cartão de cripto do painel: preço e variação batem entre a faixa e o cartão.
    getCryptoSparks(RADAR.cripto.map((c) => c.id)).catch(() => null),
  ]);

  const items: Item[] = [];
  if (macro.selic.ok) items.push({ label: "SELIC", value: fmtPct(macro.selic.data.value) });
  if (macro.cdi.ok) items.push({ label: "CDI", value: fmtPct(macro.cdi.data.value) });
  if (macro.ipca12m.ok) items.push({ label: "IPCA 12M", value: fmtPct(macro.ipca12m.data.value) });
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
      <span className="tape-live" title="Horário de Brasília. Os dados são atualizados a cada 1 a 2 minutos; cotações da B3 podem ter atraso.">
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
