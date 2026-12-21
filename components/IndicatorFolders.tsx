"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { LEVELS, type IndicatorGroup, type Level, type LiveKey } from "@/content/indicadores";
import type { LiveSnapshot } from "@/lib/live-types";
import { fmtBRL, fmtNum, fmtPts } from "@/lib/format";
import { useLive } from "@/components/brand/useLive";
import { StudyIcon } from "@/components/learn/StudyIcon";
import { QuizCard } from "@/components/learn/QuizCard";
import { useLearned } from "@/components/learn/useLearned";
import { IconOk } from "@/components/brand/Icons";

/**
 * Trilha de indicadores organizada em pastas por tema financeiro, do zero ao avançado.
 * Cada pasta tem um emblema do tema, subpastas, nível de cada conceito, teste rápido,
 * progresso salvo no navegador e, quando faz sentido, o valor atual do mercado (atualizado a cada 15 s).
 * Todo o conteúdo vai no HTML (as pastas fechadas ficam só ocultas), para busca e leitores de tela.
 */

const pct = (v: number) => `${fmtNum(v, 2)}%`;

function liveValue(snap: LiveSnapshot, k: LiveKey): { label: string; value: string; ref: string; src: string } | null {
  const t = snap.term;
  switch (k) {
    case "selic": return t.selic && { label: "Meta Selic hoje", value: `${pct(t.selic.v)} a.a.`, ref: t.selic.ref, src: "Banco Central" };
    case "cdi": return t.cdi && { label: "CDI hoje", value: `${pct(t.cdi.v)} a.a.`, ref: t.cdi.ref, src: "Banco Central" };
    case "ipca": return t.ipca && { label: "IPCA em 12 meses", value: pct(t.ipca.v), ref: t.ipca.ref, src: "IBGE via Banco Central" };
    case "poupanca": return t.poupanca && { label: "Poupança (anualizada)", value: `${pct(t.poupanca.v)} a.a.`, ref: t.poupanca.ref, src: "Banco Central" };
    case "dolar": return t.dolar && { label: "Dólar agora", value: fmtBRL(t.dolar.v, 4), ref: t.dolar.ref, src: "mercado à vista" };
    case "ibov": return t.ibov && { label: "Ibovespa agora", value: fmtPts(t.ibov.v), ref: t.ibov.ref, src: "B3" };
    case "ifix": return t.ifix ? { label: "IFIX agora", value: fmtPts(t.ifix.v), ref: t.ifix.ref, src: "B3" } : null;
    case "di1": return t.di1 ? { label: `DI futuro ${t.di1.symb}`, value: `${pct(t.di1.v)} a.a.`, ref: t.di1.ref, src: "B3" } : null;
    case "btc": {
      const b = t.cripto.find((c) => c.sym === "BTC");
      return b ? { label: "Bitcoin agora", value: fmtBRL(b.price), ref: b.chg != null ? `${b.chg >= 0 ? "+" : ""}${fmtNum(b.chg, 2)}% em 24 h` : "", src: b.src ?? "CoinGecko" } : null;
    }
  }
}

export function IndicatorFolders({ groups, live }: { groups: IndicatorGroup[]; live: LiveSnapshot }) {
  const id = useId();
  const { snap } = useLive(live);
  const { done, set } = useLearned();
  const [open, setOpen] = useState(groups[0].id);
  const [tema, setTema] = useState<string>("Todos");
  const [level, setLevel] = useState<Level | 0>(0);
  const [query, setQuery] = useState("");

  const visible = (g: IndicatorGroup) => g.items.filter((i) => !level || i.level === level);
  const themesOf = (g: IndicatorGroup) => [...new Set(visible(g).map((i) => i.tema))];

  // Abre a pasta indicada no endereço (#acoes) ou a pasta do indicador (#pl) e rola até ele
  useEffect(() => {
    const go = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (!h) return;
      const g = groups.find((x) => x.id === h || x.items.some((i) => i.id === h));
      if (!g) return;
      setOpen(g.id); setTema("Todos"); setQuery(""); setLevel(0);
      if (g.id !== h) requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView({ block: "start" }));
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [groups]);

  const pick = (gid: string) => {
    setOpen(gid); setTema("Todos"); setQuery("");
    history.replaceState(null, "", `#${gid}`);
  };

  const q = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!q) return [];
    return groups.flatMap((g) => g.items.filter((i) => `${i.name} ${i.what} ${i.tema}`.toLowerCase().includes(q)).map((i) => ({ g, i })));
  }, [q, groups]);

  const all = groups.flatMap((g) => g.items);
  const trail = LEVELS.map((l) => {
    const items = all.filter((i) => i.level === l.n);
    return { ...l, total: items.length, learned: items.filter((i) => done.has(`ind:${i.id}`)).length };
  });

  return (
    <div className="ifold">
      <div className="trail" role="group" aria-label="Filtrar por nível da trilha">
        <button type="button" className={`trail-step${level === 0 ? " is-on" : ""}`} aria-pressed={level === 0} onClick={() => setLevel(0)}>
          <span className="trail-n">0</span>
          <span className="trail-txt"><strong>Trilha completa</strong><small>{all.length} conceitos · {all.filter((i) => done.has(`ind:${i.id}`)).length} aprendidos</small></span>
        </button>
        {trail.map((l) => (
          <button key={l.n} type="button" className={`trail-step${level === l.n ? " is-on" : ""}`} aria-pressed={level === l.n} onClick={() => { setLevel(l.n); setTema("Todos"); }} title={l.text}>
            <span className="trail-n">{l.n}</span>
            <span className="trail-txt"><strong>{l.label}</strong><small>{l.learned}/{l.total} aprendidos</small></span>
            <span className="trail-bar" aria-hidden><i style={{ width: `${l.total ? (l.learned / l.total) * 100 : 0}%` }} /></span>
          </button>
        ))}
      </div>

      <div className="ifold-search">
        <label htmlFor={`${id}-q`} className="sr-only">Buscar indicador</label>
        <input id={`${id}-q`} type="search" placeholder="Buscar conceito (ex.: ROE, vacância, duration, PTAX)" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {q ? (
        <div className="ifold-results" role="region" aria-live="polite" aria-label="Resultados da busca">
          <p className="dim">{results.length} {results.length === 1 ? "conceito encontrado" : "conceitos encontrados"}</p>
          <ul>
            {results.map(({ g, i }) => (
              <li key={i.id}>
                <a href={`#${i.id}`} onClick={() => setQuery("")} style={{ ["--fc" as string]: g.color }}>
                  <span className="ifold-path">{g.title} / {i.tema}</span>
                  <strong>{i.name}</strong>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="ifold-grid" role="tablist" aria-label="Pastas de estudo">
        {groups.map((g) => {
          const on = g.id === open;
          const n = visible(g).length;
          const learned = g.items.filter((i) => done.has(`ind:${i.id}`)).length;
          return (
            <button key={g.id} type="button" role="tab" id={`${id}-tab-${g.id}`} aria-selected={on} aria-controls={g.id}
              className={`ifold-folder${on ? " is-open" : ""}`} style={{ ["--fc" as string]: g.color }} onClick={() => pick(g.id)}>
              <span className="ifold-emblem"><StudyIcon name={g.icon} /></span>
              <span className="ifold-name">{g.title}</span>
              <span className="ifold-meta">{n} {n === 1 ? "conceito" : "conceitos"}{level ? ` no nível ${level}` : ""}</span>
              <span className="ifold-prog" aria-label={`${learned} de ${g.items.length} aprendidos`}><i style={{ width: `${(learned / g.items.length) * 100}%` }} /></span>
            </button>
          );
        })}
      </div>

      {groups.map((g) => {
        const on = g.id === open;
        const themes = themesOf(g);
        const shown = on ? (tema === "Todos" ? themes : themes.filter((t) => t === tema)) : themesOf(g);
        return (
          <section key={g.id} id={g.id} role="tabpanel" aria-labelledby={`${id}-tab-${g.id}`} hidden={!on}
            className="ifold-panel glossary-item" style={{ ["--fc" as string]: g.color }}>
            <div className="ifold-head">
              <span className="ifold-emblem lg"><StudyIcon name={g.icon} /></span>
              <div>
                <p className="ifold-crumb">Estudos <span aria-hidden>/</span> Indicadores <span aria-hidden>/</span> <strong>{g.title}</strong></p>
                <h2>{g.title}</h2>
              </div>
            </div>
            <p className="muted">{g.intro}</p>
            {themes.length === 0 ? <p className="dim">Nenhum conceito deste nível nesta pasta. Escolha outro nível na trilha.</p> : (
              <div className="ifold-sub" role="group" aria-label={`Temas de ${g.title}`}>
                {["Todos", ...themes].map((t) => (
                  <button key={t} type="button" className="choice" aria-pressed={on && tema === t} onClick={() => setTema(t)}>
                    {t}{t !== "Todos" && <span className="ifold-count">{visible(g).filter((i) => i.tema === t).length}</span>}
                  </button>
                ))}
              </div>
            )}
            {shown.map((t) => (
              <div key={t} className="ifold-theme">
                <h3 className="ifold-theme-title">
                  <svg viewBox="0 0 24 24" aria-hidden><path d="M3 7a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /></svg>
                  {t}
                </h3>
                <div className="grid grid-2">
                  {visible(g).filter((i) => i.tema === t).map((i) => {
                    const lv = i.live ? liveValue(snap, i.live) : null;
                    const learned = done.has(`ind:${i.id}`);
                    return (
                      <article key={i.id} id={i.id} className={`card glossary-item ind-card${learned ? " is-learned" : ""}`}>
                        <div className="ind-top">
                          <span className={`lvl lvl-${i.level}`}>{LEVELS[i.level - 1].short}</span>
                          {learned && <span className="ind-done"><IconOk className="ok-ico" />Aprendido</span>}
                        </div>
                        <h4>{i.name}</h4>
                        {lv && (
                          <div className="ind-live" title={`Fonte: ${lv.src}`}>
                            <span className="ind-live-dot" aria-hidden />
                            <span className="ind-live-label">{lv.label}</span>
                            <strong>{lv.value}</strong>
                            <small>{lv.src}{lv.ref ? ` · ${lv.ref}` : ""}</small>
                          </div>
                        )}
                        <p>{i.what}</p>
                        {i.formula && <div className="formula">{i.formula}</div>}
                        {i.example && <p className="dim">{i.example}</p>}
                        <p className="muted"><strong>Como ler:</strong> {i.read}</p>
                        {i.caveat && <p className="notice" style={{ marginTop: 8 }}>{i.caveat}</p>}
                        {i.quiz && <QuizCard quiz={i.quiz} onCorrect={() => set(`ind:${i.id}`, true)} />}
                        <button type="button" className={`learn-toggle${learned ? " on" : ""}`} aria-pressed={learned} onClick={() => set(`ind:${i.id}`, !learned)}>
                          {learned ? "Marcar como não aprendido" : "Marcar como aprendido"}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
