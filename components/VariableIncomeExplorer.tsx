"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import type { AssetClass, ListedAsset } from "@/lib/market";
import { fmtBRL, fmtBRLCompact, fmtCompact, fmtPct, trendClass } from "@/lib/format";
import { AssetSheet } from "./AssetSheet";

const CLASSES: Array<{ id: AssetClass; hint: string }> = [
  { id: "Ações", hint: "Empresas listadas na B3" },
  { id: "FIIs", hint: "Fundos imobiliários: renda mensal isenta de IR para PF (com regras); desde 2027 o fundo paga 5% sobre LCI e CRI novos" },
  { id: "ETFs", hint: "Fundos de índice: diversificação com uma só compra" },
  { id: "BDRs", hint: "Recibos de ações estrangeiras negociados na B3" },
  { id: "Fiagro", hint: "Fundos do agronegócio, parecidos com FIIs; desde 2027 o fundo paga 5% sobre LCA e CRA novos" },
  { id: "FI-Infra", hint: "Fundos de debêntures de infraestrutura, isentos de IR" },
  { id: "Cripto", hint: "Os 30 maiores criptoativos por valor de mercado" },
];

type Sort = "volume" | "alta" | "queda" | "valor";
const PAGE = 30;

type Live = Record<string, { price: number; changePercent: number | null; time: string }>;

export function VariableIncomeExplorer({ assets: listAssets, updatedAt }: { assets: ListedAsset[]; updatedAt: string }) {
  // Cotações ao vivo (mesma fonte da barra superior) para as linhas visíveis; o resto fica com a lista da B3
  const [live, setLive] = useState<Live>({});
  const assets = useMemo(() => listAssets.map((a) => {
    const q = live[a.symbol];
    return q ? { ...a, price: q.price, changePercent: q.changePercent, time: q.time, quoteSource: "ao vivo" } : a;
  }), [listAssets, live]);
  const [cls, setCls] = useState<AssetClass>("Ações");
  const [sector, setSector] = useState("todos");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("volume");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [tradedOnly, setTradedOnly] = useState(false);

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
        (!tradedOnly || (a.volume ?? 0) > 0) &&
        (!q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)),
    );
    const v = (n: number | null) => n ?? -Infinity;
    return filtered.sort((a, b) =>
      sort === "alta" ? v(b.changePercent) - v(a.changePercent)
        : sort === "queda" ? (a.changePercent ?? Number.MAX_VALUE) - (b.changePercent ?? Number.MAX_VALUE)
          : sort === "valor" ? v(b.marketCap) - v(a.marketCap)
            : v(b.volume) - v(a.volume),
    );
  }, [assets, cls, sector, query, sort, tradedOnly]);

  const visible = rows.slice(0, limit).filter((a) => a.assetClass !== "Cripto" && !live[a.symbol]).map((a) => a.symbol).slice(0, 40).join(",");
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    fetch(`/api/mercado/cotacoes?s=${visible}`).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (alive && j?.quotes) setLive((prev) => ({ ...prev, ...j.quotes }));
    }).catch(() => {});
    return () => { alive = false; };
  }, [visible]);

  const pick = (c: AssetClass) => { setCls(c); setSector("todos"); setLimit(PAGE); setOpen(null); };

  // Amplitude do pregão na classe/setor filtrados
  const breadth = useMemo(() => {
    const ch = rows.map((a) => a.changePercent).filter((x): x is number => x != null && Number.isFinite(x));
    const up = ch.filter((x) => x > 0.05).length, down = ch.filter((x) => x < -0.05).length;
    const sorted = [...ch].sort((a, b) => a - b);
    const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
    const fin = rows.reduce((s, a) => s + (a.volume != null ? (cls === "Cripto" ? a.volume : a.volume * (a.price ?? 0)) : 0), 0);
    const capW = rows.filter((a) => a.marketCap && a.changePercent != null);
    const capSum = capW.reduce((s, a) => s + a.marketCap!, 0);
    const weighted = capSum ? capW.reduce((s, a) => s + a.changePercent! * a.marketCap!, 0) / capSum : null;
    return { up, down, flat: ch.length - up - down, n: ch.length, median, fin, weighted };
  }, [rows, cls]);
  const canSheet = cls !== "Cripto";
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
        {cls !== "Cripto" && (
          <button type="button" className="choice" aria-pressed={tradedOnly} onClick={() => { setTradedOnly((v) => !v); setLimit(PAGE); }}>
            Só com negócios hoje
          </button>
        )}
      </div>

      {breadth.n > 0 && (
        <div className="breadth" aria-label="Resumo do pregão nos ativos filtrados">
          <div className="breadth-bar" aria-hidden>
            <i className="b-up" style={{ flex: breadth.up }} /><i className="b-flat" style={{ flex: breadth.flat }} /><i className="b-down" style={{ flex: breadth.down }} />
          </div>
          <dl className="breadth-kpis">
            <div><dt>Altas · estáveis · quedas</dt><dd><span className="up">{breadth.up}</span> · {breadth.flat} · <span className="down">{breadth.down}</span></dd></div>
            <div><dt>Variação mediana</dt><dd className={trendClass(breadth.median)}>{fmtPct(breadth.median, true)}</dd></div>
            {breadth.weighted != null && <div><dt>Ponderada por valor de mercado</dt><dd className={trendClass(breadth.weighted)}>{fmtPct(breadth.weighted, true)}</dd></div>}
            <div><dt>Volume financeiro {cls === "Cripto" ? "24h" : "estimado"}</dt><dd>{fmtBRLCompact(breadth.fin)}</dd></div>
          </dl>
        </div>
      )}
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
              <Fragment key={a.assetClass + a.symbol}>
              <tr className={open === a.symbol ? "is-open" : ""}>
                <td>{canSheet ? (
                  <button type="button" className="as-toggle" aria-expanded={open === a.symbol} onClick={() => setOpen(open === a.symbol ? null : a.symbol)}>
                    <strong>{a.symbol}</strong><span className="as-toggle-l">{open === a.symbol ? "Fechar ficha" : "Ver ficha"}</span>
                  </button>) : <strong>{a.symbol}</strong>}<div className="dim" style={{ maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</div></td>
                {sectors.length > 0 && <td className="muted">{a.sector ?? "—"}</td>}
                <td className="num">{fmtBRL(a.price)}{a.time && <div className="dim" title="Horário do último negócio (B3 via Yahoo Finance, atraso de 15 min)">{new Date(a.time).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}</div>}</td>
                <td className={`num ${trendClass(a.changePercent)}`}>{fmtPct(a.changePercent, true)}</td>
                <td className="num">{a.volume === null ? "—" : cls === "Cripto" ? fmtBRLCompact(a.volume) : a.volume === 0 ? <span className="dim">sem negócios</span> : fmtCompact(a.volume)}</td>
                {showCap && <td className="num">{fmtBRLCompact(a.marketCap)}</td>}
              </tr>
              {open === a.symbol && (
                <tr className="as-row"><td colSpan={6}><AssetSheet symbol={a.symbol} /></td></tr>
              )}
              </Fragment>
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
        {cls !== "Cripto" && `Lista completa da B3 nesta classe: ${counts.get(cls) ?? 0} ativos, inclusive os de pouca negociação (mercado fracionário e direitos de subscrição ficam de fora). `}
        Preço e variação com horário embaixo: B3 via Yahoo Finance (atraso de 15 min), a mesma fonte da barra superior; sem horário: lista da B3 (brapi) lida em{" "}
        {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(updatedAt))}; cripto: CoinGecko. Variação de preço não é recomendação de compra ou venda.
      </p>
    </div>
  );
}
