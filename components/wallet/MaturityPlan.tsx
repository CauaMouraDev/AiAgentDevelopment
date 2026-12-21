"use client";

import { useState } from "react";
import { BROKERS, curveRead, daysUntil, fmtDate, kindLabel, netAnnual, rateLabel, reinvestOptions, type Holding, type TesouroLite } from "@/lib/wallet";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(2).replace(".", ",")}%` : "—");
const NEAR = 90;
const HORIZONS: Array<[number, string]> = [[180, "6 meses"], [365, "1 ano"], [730, "2 anos"], [1095, "3 anos"], [1825, "5 anos"]];

const addDays = (isoDate: string, n: number) => {
  const [y, m, d] = isoDate.split("-").map(Number);
  const t = new Date(y, m - 1, d + n);
  return `${String(t.getDate()).padStart(2, "0")}/${String(t.getMonth() + 1).padStart(2, "0")}`;
};

/** Marcas do eixo: some as que encostariam na anterior; as "apertadas" somem no celular. */
function axisTicks(maxDays: number) {
  const out: Array<{ d: number; tight: boolean }> = [];
  let prev = 0, prevWide = 0;
  for (const d of [90, 365, 730, 1825]) {
    if (d >= maxDays * 0.96) continue;
    const f = d / maxDays;
    if (f - prev < 0.07) continue;
    const tight = f - prevWide < 0.2;
    out.push({ d, tight });
    prev = f;
    if (!tight) prevWide = f;
  }
  return out;
}

export function MaturityPlan({ items, tesouro, tesouroAsOf, cdi, ipca, brokers }: {
  items: Array<Holding & { v: number }>; tesouro: TesouroLite[]; tesouroAsOf: string | null; cdi: number; ipca: number; brokers: string[];
}) {
  const rf = items.filter((h) => h.maturity).map((h) => ({ ...h, days: daysUntil(h.maturity!) })).sort((a, b) => a.days - b.days);
  const noDate = items.filter((h) => !h.maturity && h.kind !== "poupanca");
  if (!rf.length && !noDate.length) return <p className="dim">Adicione títulos de renda fixa com data de vencimento para ver o plano.</p>;
  const near = rf.filter((h) => h.days <= NEAR);
  const later = rf.filter((h) => h.days > NEAR);
  const maxDays = Math.max(730, ...rf.map((h) => h.days));

  return (
    <div className="mp">
      {rf.length > 0 && (
        <div className="mp-ladder" role="img" aria-label={`Escada de vencimentos: ${rf.map((h) => `${h.name} em ${fmtDate(h.maturity!)}`).join("; ")}`}>
          <div className="mp-axis" aria-hidden>
            <span style={{ left: 0 }}>hoje</span>
            {axisTicks(maxDays).map(({ d, tight }) => <span key={d} className={tight ? "is-tight" : undefined} style={{ left: `${(d / maxDays) * 100}%` }}>{d === 90 ? "90 dias" : `${d / 365} ano${d > 365 ? "s" : ""}`}</span>)}
          </div>
          <div className="mp-near-zone" style={{ width: `${(NEAR / maxDays) * 100}%` }} aria-hidden />
          {rf.map((h, i) => (
            <span key={h.id} className={`mp-pin${h.days <= NEAR ? " is-near" : ""}`} style={{ left: `${Math.max(0, Math.min(100, (h.days / maxDays) * 100))}%`, ["--h" as string]: `${18 + Math.min(1, h.v / Math.max(...rf.map((x) => x.v))) * 48}px`, ["--i" as string]: i }}
              title={`${h.name}: ${brl(h.v)} em ${fmtDate(h.maturity!)}`} />
          ))}
        </div>
      )}

      {near.map((h) => <NearCard key={h.id} h={h} tesouro={tesouro} tesouroAsOf={tesouroAsOf} cdi={cdi} ipca={ipca} brokers={brokers} />)}

      {later.length > 0 && (
        <ul className="mp-later">
          {later.map((h) => (
            <li key={h.id}>
              <b>{h.name}</b><span>{rateLabel(h)}</span><span>{brl(h.v)}</span>
              <span className="dim">vence em {fmtDate(h.maturity!)} · {h.days} dias · o plano abre em {addDays(h.maturity!, -NEAR)}</span>
            </li>
          ))}
        </ul>
      )}
      {noDate.length > 0 && <p className="dim mp-nodate">Sem data de vencimento: {noDate.map((h) => h.name).join(", ")}. Informe a data na tabela de ativos para entrar no plano.</p>}
    </div>
  );
}

function NearCard({ h, tesouro, tesouroAsOf, cdi, ipca, brokers }: {
  h: Holding & { v: number; days: number }; tesouro: TesouroLite[]; tesouroAsOf: string | null; cdi: number; ipca: number; brokers: string[];
}) {
  const [hz, setHz] = useState(365);
  const opts = reinvestOptions(h, hz, tesouro, cdi, ipca);
  const read = curveRead(tesouro, cdi, hz);
  const cur = netAnnual(h, hz, cdi, ipca);
  const mine = BROKERS.filter((b) => brokers.includes(b.id));
  const best = opts[0];
  const due = h.days < 0 ? `venceu há ${-h.days} dia${h.days === -1 ? "" : "s"}` : h.days === 0 ? "vence hoje" : `vence em ${h.days} dia${h.days === 1 ? "" : "s"}`;

  return (
    <article className="mp-card" aria-label={`Plano de reinvestimento: ${h.name}`}>
      <header className="mp-head">
        <div>
          <span className="mp-k">{kindLabel(h.kind)} · perto do vencimento</span>
          <h4>{h.name}</h4>
          <p>{rateLabel(h)} · {brl(h.v)}{h.issuer ? ` · ${h.issuer}` : ""}</p>
        </div>
        <div className={`mp-count${h.days <= 15 ? " is-hot" : ""}`}><b>{Math.max(0, h.days)}</b><span>{due}</span></div>
      </header>

      <div className="mp-hz" role="radiogroup" aria-label="Por quanto tempo quer reinvestir?">
        <span>Reinvestir por</span>
        {HORIZONS.map(([d, l]) => <button key={d} type="button" role="radio" aria-checked={hz === d} className={hz === d ? "on" : ""} onClick={() => setHz(d)}>{l}</button>)}
      </div>

      {opts.length > 0 ? (
        <ol className="mp-opts">
          {opts.map((o, i) => (
            <li key={o.id} className={`${i === 0 ? "is-best" : ""}${o.line ? " is-line" : ""}`}>
              <span className="mp-rank">{i + 1}</span>
              <div className="mp-o-main">
                <b>{o.title}</b>
                <small>{o.where} · {o.rateText}{o.line ? " · mesma linha" : ""}</small>
                <small className="dim">{o.note}</small>
              </div>
              <div className="mp-o-num"><b>{pct(o.net)}</b><small>líquido a.a.</small></div>
            </li>
          ))}
        </ol>
      ) : <p className="dim">As taxas do Tesouro Direto estão indisponíveis agora. Tente de novo em alguns minutos.</p>}

      <div className="mp-facts">
        {Number.isFinite(cur) && <p>Hoje seu título rende cerca de <b>{pct(cur)}</b> ao ano líquido{best ? <>; a melhor opção acima rende <b>{pct(best.net)}</b> ({best.net >= cur ? "+" : ""}{((best.net - cur) * 100).toFixed(2).replace(".", ",")} p.p.)</> : null}.</p>}
        {!h.rate && <p className="dim">Informe a taxa do título na tabela de ativos para comparar com precisão.</p>}
        {read && <p>{read.text}</p>}
      </div>

      <div className="mp-where">
        <span className="mp-sub">Onde encontrar</span>
        <ul>
          <li><a href="https://www.tesourodireto.com.br" target="_blank" rel="noopener noreferrer">Tesouro Direto</a><small>em qualquer corretora ou no app oficial</small></li>
          {mine.filter((b) => b.id !== "tesouro").map((b) => (
            <li key={b.id}><a href={b.url} target="_blank" rel="noopener noreferrer">{b.name}</a><small>área de renda fixa: procure {kindLabel(h.kind)} ou CDB com vencimento perto de {hz >= 365 ? `${hz / 365} ano${hz > 365 ? "s" : ""}` : "6 meses"}</small></li>
          ))}
        </ul>
        {!mine.length && <p className="dim">Escolha seus bancos e corretoras acima para ver onde procurar.</p>}
        <p className="dim mp-honest">Ofertas de CDB, LCI e LCA mudam várias vezes ao dia e não têm uma fonte pública única. Use o alvo mínimo da lista para comparar com o que aparecer na sua corretora.</p>
      </div>

      {h.days >= 0 && (
        <ol className="mp-agenda" aria-label="Agenda">
          {h.days > 15 && <li><b>{addDays(h.maturity!, -15)}</b> Compare ofertas com o alvo mínimo</li>}
          {h.days > 1 && <li><b>{addDays(h.maturity!, -1)}</b> Confirme a taxa escolhida e o saldo que vai cair</li>}
          <li><b>{addDays(h.maturity!, 0)}</b> O dinheiro cai na conta da corretora (D+0 ou D+1): reinvista no mesmo dia para não ficar parado</li>
        </ol>
      )}
      <p className="mp-src dim">Taxas do Tesouro Direto: vitrine oficial{tesouroAsOf ? `, ${tesouroAsOf}` : ""}. Inclui taxa de custódia da B3 (0,20% a.a.) e IR regressivo. Educativo, não é recomendação.</p>
    </article>
  );
}
