import { getListedAssets, withLiveQuotes } from "@/lib/market";
import { fmtDateTime } from "@/lib/format";
import { getLiveSnapshot } from "@/lib/live-snapshot";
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
  // Mesma fonte e mesmo horário da barra superior para os papéis do mapa
  const [top0, snap] = await Promise.all([
    withLiveQuotes([...byCompany.values()].sort((a, b) => b.marketCap! - a.marketCap!).slice(0, count)),
    getLiveSnapshot().catch(() => null),
  ]);
  // Papéis que também estão na barra de cotações usam a MESMA observação (preço, variação e horário):
  // antes, barra e mapa faziam consultas separadas com caches diferentes e podiam mostrar −0,15% e −0,14%.
  const tape = new Map((snap?.tape ?? []).filter((x) => x.fmt === "brl" && x.chg != null).map((x) => [x.k, x]));
  const top = top0.map((a) => {
    const x = tape.get(a.symbol);
    if (!x || a.price == null) return a;
    return { ...a, price: x.v, changePercent: x.chg, marketCap: a.marketCap ? (a.marketCap * x.v) / a.price : a.marketCap, time: x.t ?? a.time };
  });
  const data: HeatmapItem[] = top
    .filter((a) => a.changePercent != null && a.price != null)
    .map((a) => ({ sym: a.symbol, name: a.name, sector: a.sector, cap: a.marketCap!, chg: a.changePercent!, price: a.price! }));
  if (data.length < 5) return null;

  // Só diz "hoje" quando o dado é de hoje (horário de Brasília); senão, informa a data da leitura
  const day = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  // Referência = horário do último negócio das cotações ao vivo (não o horário da consulta)
  const times = top.map((a) => a.time).filter((t): t is string => !!t).sort();
  const ref = times.at(-1) ?? r.fetchedAt;
  const read = new Date(ref);
  const when = day(read) === day(new Date()) ? "hoje" : `em ${day(read).slice(0, 5)}`;
  return <MarketHeatmap data={data} title={`As ${data.length} maiores empresas da B3 ${when}`} updatedAt={times.length ? `último negócio ${fmtDateTime(ref)} · B3 via Yahoo Finance, atraso de 15 min` : `lista da B3 (brapi) lida em ${fmtDateTime(r.fetchedAt)}`} />;
}
