import { LiveClock } from "./LiveClock";
import { LiveTape } from "./LiveTape";
import { MotionToggle } from "./MotionToggle";
import { getLiveSnapshot } from "@/lib/live-snapshot";

/** Faixa de cotações ao vivo (BCB, Yahoo Finance, CoinGecko). Só mostra dados que vieram das fontes. */
export async function TickerTape() {
  const snap = await getLiveSnapshot().catch(() => null);
  if (!snap || snap.tape.length === 0) return null;
  return (
    <div className="tape" role="region" aria-label="Cotações e indicadores">
      <span className="tape-live" title="Horário de Brasília. Sincroniza com as fontes a cada 5 segundos. Cripto em tempo real, negócio a negócio (Binance, pares em reais). Câmbio à vista com poucos segundos de defasagem. Ações e Ibovespa com o atraso de 15 minutos que a B3 exige para dados gratuitos.">
        <i /> <LiveClock />
      </span>
      <MotionToggle />
      <LiveTape initial={snap} />
    </div>
  );
}
