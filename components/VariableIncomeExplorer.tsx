"use client";

import { useMemo, useState } from "react";
import type { AssetClass, ListedAsset } from "@/lib/market";
import { fmtBRL, fmtBRLCompact, fmtCompact, fmtPct, trendClass } from "@/lib/format";

const CLASSES: Array<{ id: AssetClass; hint: string }> = [
  { id: "Ações", hint: "Empresas listadas na B3" },
  { id: "FIIs", hint: "Fundos imobiliários: renda mensal isenta de IR para PF (com regras)" },
  { id: "ETFs", hint: "Fundos de índice: diversificação com uma só compra" },
  { id: "BDRs", hint: "Recibos de ações estrangeiras negociados na B3" },
  { id: "Fiagro", hint: "Fundos do agronegócio, parecidos com FIIs" },
  { id: "FI-Infra", hint: "Fundos de debêntures de infraestrutura, isentos de IR" },
  { id: "Cripto", hint: "Os 30 maiores criptoativos por valor de mercado" },
];

type Sort = "volume" | "alta" | "queda" | "valor";
const PAGE = 30;

export function VariableIncomeExplorer({ assets, updatedAt }: { assets: ListedAsset[]; updatedAt: string }) {
  const [cls, setCls] = useState<AssetClass>("Ações");
  const [sector, setSector] = useState("todos");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("volume");
  const [limit, setLimit] = useState(PAGE);

  const counts = useMemo(() => {
    const c = new Map<AssetClass, number>();
    for (const a of assets) c.set(a.assetClass, (c.get(a.assetClass) ?? 0) + 1);
    return c;
  }, [assets]);

  const sectors = useMemo(
    () => [...new Set(assets.filter((a) => a.assetClass === cls && a.sector).map((a) => a.sector!))].sort(),
    [assets, cls],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = assets.filter(
      (a) =>
        a.assetClass === cls &&
        (sector === "todos" || a.sector === sector) &&
        (!q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)),
    );
    const v = (n: number | null) => n ?? -Infinity;
    return filtered.sort((a, b) =>
      sort === "alta" ? v(b.changePercent) - v(a.changePercent)
        : sort === "queda" ? (a.changePercent ?? Number.MAX_VALUE) - (b.changePercent ?? Number.MAX_VALUE)
          : sort === "valor" ? v(b.marketCap) - v(a.marketCap)
            : v(b.volume) - v(a.volume),
    );
  }, [assets, cls, sector, query, sort]);

  const pick = (c: AssetClass) => { setCls(c); setSector("todos"); setLimit(PAGE); };
  const showCap = cls === "Ações" || cls === "Cripto";

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="Classe de ativo">
        {CLASSES.filter((c) => counts.get(c.id)).map((c) => (
          <button key={c.id} role="tab" aria-selected={cls === c.id} className="tab" onClick={() => pick(c.id)}>
            {c.id} <span className="dim">{counts.get(c.id)}</span>
          </button>
        ))}
      </div>
      <p className="muted" style={{ margin: "10px 0 14px" }}>{CLASSES.find((c) => c.id === cls)?.hint}</p>

      <div className="card filters" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
        <div style={{ flex: "2 1 220px" }}>
          <label htmlFor="vi-q">Buscar por código ou nome</label>
          <input id="vi-q" value={query} placeholder={cls === "Cripto" ? "BTC, Ethereum..." : "PETR4, Itaú, HGLG..."} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
        </div>
        {sectors.length > 0 && (
          <div style={{ flex: "1 1 200px" }}>
            <label htmlFor="vi-sector">Setor</label>
            <select id="vi-sector" value={sector} onChange={(e) => { setSector(e.target.value); setLimit(PAGE); }}>
              <option value="todos">Todos os setores</option>
              {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        )}
        <div style={{ flex: "1 1 200px" }}>
          <label htmlFor="vi-sort">Ordenar por</label>
          <select id="vi-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="volume">Mais negociados</option>
            <option value="alta">Maiores altas do dia</option>
            <option value="queda">Maiores quedas do dia</option>
            {showCap && <option value="valor">Maior valor de mercado</option>}
          </select>
        </div>
      </div>

      <div className="table-wrap" tabIndex={0} role="region" aria-label="Tabela de renda variável" style={{ marginTop: 14 }}>
        <table>
          <thead>
            <tr>
              <th>Ativo</th>
              {sectors.length > 0 && <th>Setor</th>}
              <th className="num">Preço</th>
              <th className="num">{cls === "Cripto" ? "24h" : "Dia"}</th>
              <th className="num">{cls === "Cripto" ? "Volume 24h (R$)" : "Volume (qtd.)"}</th>
              {showCap && <th className="num">Valor de mercado</th>}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((a) => (
              <tr key={a.assetClass + a.symbol}>
                <td><strong>{a.symbol}</strong><div className="dim" style={{ maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</div></td>
                {sectors.length > 0 && <td className="muted">{a.sector ?? "—"}</td>}
                <td className="num">{fmtBRL(a.price)}</td>
                <td className={`num ${trendClass(a.changePercent)}`}>{fmtPct(a.changePercent, true)}</td>
                <td className="num">{a.volume === null ? "—" : cls === "Cripto" ? fmtBRLCompact(a.volume) : fmtCompact(a.volume)}</td>
                {showCap && <td className="num">{fmtBRLCompact(a.marketCap)}</td>}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="muted">Nenhum ativo encontrado com esses filtros.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="center" style={{ marginTop: 14 }}>
          <button className="btn btn-ghost" onClick={() => setLimit((l) => l + PAGE)}>Mostrar mais ({rows.length - limit} restantes)</button>
        </div>
      )}
      <p className="dim" style={{ marginTop: 10 }}>
        Fontes: brapi.dev (B3) e CoinGecko (cripto) · atualizado em{" "}
        {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(updatedAt))}.
        Cotações podem ter atraso. Variação de preço não é recomendação de compra ou venda.
      </p>
    </div>
  );
}
