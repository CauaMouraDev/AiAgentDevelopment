import { getListedAssets } from "@/lib/market";
import { fmtDateTime } from "@/lib/format";
import { MarketHeatmap, type HeatmapItem } from "./MarketHeatmap";

/** Busca as maiores empresas da B3 (brapi) e monta o mapa do mercado. Sem dados, não mostra nada. */
export async function MarketMap({ count = 30 }: { count?: number }) {
  const r = await getListedAssets();
  if (!r.ok) return <p className="notice">Mapa do mercado indisponível agora: {r.error}</p>;

  // Uma entrada por empresa (PETR3 e PETR4 têm o mesmo valor de mercado): fica a classe mais negociada.
  const byCompany = new Map<string, (typeof r.data)[number]>();
  for (const a of r.data) {
    if (a.assetClass !== "Ações" || !a.marketCap || a.changePercent == null || a.price == null) continue;
    const key = a.symbol.slice(0, 4);
    const prev = byCompany.get(key);
    if (!prev || (a.volume ?? 0) > (prev.volume ?? 0)) byCompany.set(key, a);
  }
  const data: HeatmapItem[] = [...byCompany.values()]
    .sort((a, b) => b.marketCap! - a.marketCap!)
    .slice(0, count)
    .map((a) => ({ sym: a.symbol, name: a.name, sector: a.sector, cap: a.marketCap!, chg: a.changePercent!, price: a.price! }));
  if (data.length < 5) return null;

  // Só diz "hoje" quando o dado é de hoje (horário de Brasília); senão, informa a data da leitura
  const day = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const read = new Date(r.fetchedAt);
  const when = day(read) === day(new Date()) ? "hoje" : `em ${day(read).slice(0, 5)}`;
  return <MarketHeatmap data={data} title={`As ${data.length} maiores empresas da B3 ${when}`} updatedAt={fmtDateTime(r.fetchedAt)} />;
}
