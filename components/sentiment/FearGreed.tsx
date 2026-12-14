import { getSentiment, type SentimentResult } from "@/lib/sentiment";
import { GaugeCard } from "./GaugeCard";

/** Painel de medo e ganância: B3 (cálculo aberto), EUA (CNN) e cripto (Alternative.me). */
export async function FearGreed() {
  const s = await getSentiment();
  return (
    <div className="fg-grid">
      {([s.b3, s.eua, s.cripto] as SentimentResult[]).map((r, i) =>
        r.ok ? <GaugeCard key={r.data.id} g={r.data} /> : (
          <div key={i} className="card fg-card fg-off">
            <span className="fg-title">{["Bolsa brasileira", "Bolsa americana", "Criptoativos"][i]}</span>
            <p className="dim">Fonte fora do ar agora ({r.source}). Não mostramos número estimado; tente de novo em alguns minutos.</p>
          </div>
        ),
      )}
    </div>
  );
}
