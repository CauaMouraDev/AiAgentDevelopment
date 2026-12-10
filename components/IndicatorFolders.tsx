"use client";

import { useEffect, useId, useMemo, useState } from "react";
import type { IndicatorGroup } from "@/content/indicadores";

/**
 * Estudo de indicadores organizado em pastas por tema financeiro.
 * Cada pasta (Juros e inflação, Renda fixa, Ações...) se divide em subpastas por tema
 * (Valuation, Dividendos, Risco...). Links com #pasta ou #indicador abrem a pasta certa.
 * Todo o conteúdo vai no HTML (as pastas fechadas ficam só ocultas), para busca e leitores de tela.
 */
export function IndicatorFolders({ groups }: { groups: IndicatorGroup[] }) {
  const id = useId();
  const [open, setOpen] = useState(groups[0].id);
  const [tema, setTema] = useState<string>("Todos");
  const [query, setQuery] = useState("");

  const themesOf = (g: IndicatorGroup) => [...new Set(g.items.map((i) => i.tema))];

  // Abre a pasta indicada no endereço (#acoes) ou a pasta do indicador (#pl) e rola até ele
  useEffect(() => {
    const go = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (!h) return;
      const g = groups.find((x) => x.id === h || x.items.some((i) => i.id === h));
      if (!g) return;
      setOpen(g.id); setTema("Todos"); setQuery("");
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

  return (
    <div className="ifold">
      <div className="ifold-search">
        <label htmlFor={`${id}-q`} className="sr-only">Buscar indicador</label>
        <input id={`${id}-q`} type="search" placeholder="Buscar indicador (ex.: ROE, vacância, duration)" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {q ? (
        <div className="ifold-results" role="region" aria-live="polite" aria-label="Resultados da busca">
          <p className="dim">{results.length} {results.length === 1 ? "indicador encontrado" : "indicadores encontrados"}</p>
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

      <div className="ifold-grid" role="tablist" aria-label="Pastas de indicadores">
        {groups.map((g) => {
          const on = g.id === open;
          const themes = themesOf(g);
          return (
            <button key={g.id} type="button" role="tab" id={`${id}-tab-${g.id}`} aria-selected={on} aria-controls={g.id}
              className={`ifold-folder${on ? " is-open" : ""}`} style={{ ["--fc" as string]: g.color }} onClick={() => pick(g.id)}>
              <svg className="ifold-ico" viewBox="0 0 24 24" aria-hidden>
                {on ? <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H7.5a2 2 0 0 0-1.9 1.4L3 19V7Zm2.2 13 2.3-7.2a1 1 0 0 1 1-.8H22l-2.4 7.3a1 1 0 0 1-1 .7H5.2Z" />
                  : <path d="M3 7a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />}
              </svg>
              <span className="ifold-name">{g.title}</span>
              <span className="ifold-meta">{g.items.length} indicadores · {themes.length} {themes.length === 1 ? "tema" : "temas"}</span>
            </button>
          );
        })}
      </div>

      {groups.map((g) => {
        const on = g.id === open;
        const themes = themesOf(g);
        const shown = on ? (tema === "Todos" ? themes : themes.filter((t) => t === tema)) : themes;
        return (
          <section key={g.id} id={g.id} role="tabpanel" aria-labelledby={`${id}-tab-${g.id}`} hidden={!on}
            className="ifold-panel glossary-item" style={{ ["--fc" as string]: g.color }}>
            <p className="ifold-crumb">Indicadores <span aria-hidden>/</span> <strong>{g.title}</strong></p>
            <h2>{g.title}</h2>
            <p className="muted">{g.intro}</p>
            <div className="ifold-sub" role="group" aria-label={`Temas de ${g.title}`}>
              {["Todos", ...themes].map((t) => (
                <button key={t} type="button" className="choice" aria-pressed={on && tema === t} onClick={() => setTema(t)}>
                  {t}{t !== "Todos" && <span className="ifold-count">{g.items.filter((i) => i.tema === t).length}</span>}
                </button>
              ))}
            </div>
            {shown.map((t) => (
              <div key={t} className="ifold-theme">
                <h3 className="ifold-theme-title">
                  <svg viewBox="0 0 24 24" aria-hidden><path d="M3 7a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /></svg>
                  {t}
                </h3>
                <div className="grid grid-2">
                  {g.items.filter((i) => i.tema === t).map((i) => (
                    <article key={i.id} id={i.id} className="card glossary-item">
                      <h4>{i.name}</h4>
                      <p>{i.what}</p>
                      {i.formula && <div className="formula">{i.formula}</div>}
                      {i.example && <p className="dim">{i.example}</p>}
                      <p className="muted"><strong>Como ler:</strong> {i.read}</p>
                      {i.caveat && <p className="notice" style={{ marginTop: 8 }}>{i.caveat}</p>}
                    </article>
                  ))}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
