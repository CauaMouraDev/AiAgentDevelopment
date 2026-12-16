"use client";

import { useEffect, useMemo, useState } from "react";
import { SetaFora } from "@/components/brand/Icons";
import { NEWS_TOPICS, type NewsItem, type NewsSource, type NewsTopic } from "@/lib/news-types";

const SOURCES: NewsSource[] = ["InfoMoney", "Bloomberg Línea", "Google News"];
const PAGE = 24;
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function timeAgo(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? "dia" : "dias"}`;
}

const clock = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Hora fixa no HTML do servidor; "há X min" só depois de montar no navegador, para não divergir na hidratação. */
function TimeAgo({ iso }: { iso: string }) {
  const [rel, setRel] = useState<string | null>(null);
  useEffect(() => {
    setRel(timeAgo(iso));
    const t = setInterval(() => setRel(timeAgo(iso)), 60_000);
    return () => clearInterval(t);
  }, [iso]);
  return <time dateTime={iso}>{rel ?? clock.format(new Date(iso))}</time>;
}

export function NewsCard({ n, featured = false }: { n: NewsItem; featured?: boolean }) {
  return (
    <a href={n.link} target="_blank" rel="noopener noreferrer" className={`news-card card ${featured ? "news-featured" : ""}`}>
      <div className="news-meta">
        <span className={`news-source src-${n.source === "InfoMoney" ? "im" : n.source === "Bloomberg Línea" ? "bl" : "gn"}`}>
          {n.source === "Google News" ? n.publisher : n.source}
        </span>
        <span className="dim">{n.topic} · <TimeAgo iso={n.publishedAt} /></span>
      </div>
      <h3 className="news-title">{n.title}</h3>
      {n.summary && <p className="muted news-summary">{n.summary}</p>}
      <span className="news-link">Ler em {n.source === "Google News" ? n.publisher : n.source} <SetaFora /></span>
    </a>
  );
}

export function NewsBrowser({ items }: { items: NewsItem[] }) {
  const [source, setSource] = useState<NewsSource | "todas">("todas");
  const [topic, setTopic] = useState<NewsTopic | "todos">("todos");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const filtered = useMemo(() => {
    const q = plain(query.trim());
    return items.filter(
      (n) =>
        (source === "todas" || n.source === source) &&
        (topic === "todos" || n.topic === topic) &&
        (!q || plain(`${n.title} ${n.summary} ${n.publisher}`).includes(q)),
    );
  }, [items, source, topic, query]);

  return (
    <div>
      <div className="card filters">
        <div className="filter-row">
          <span className="filter-label">Fonte</span>
          <div className="choice-group">
            <button type="button" className="choice" aria-pressed={source === "todas"} onClick={() => { setSource("todas"); setLimit(PAGE); }}>Todas</button>
            {SOURCES.map((s) => (
              <button key={s} type="button" className="choice" aria-pressed={source === s} onClick={() => { setSource(s); setLimit(PAGE); }}>{s}</button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">Tema</span>
          <div className="choice-group">
            <button type="button" className="choice" aria-pressed={topic === "todos"} onClick={() => { setTopic("todos"); setLimit(PAGE); }}>Todos</button>
            {NEWS_TOPICS.map((t) => (
              <button key={t} type="button" className="choice" aria-pressed={topic === t} onClick={() => { setTopic(t); setLimit(PAGE); }}>{t}</button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <label className="filter-label" htmlFor="news-q">Buscar</label>
          <input id="news-q" type="search" value={query} placeholder="Selic, Petrobras, dólar..." onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} style={{ maxWidth: 360 }} />
        </div>
      </div>

      <p className="dim" style={{ margin: "14px 0" }} aria-live="polite">{filtered.length} {filtered.length === 1 ? "notícia" : "notícias"}</p>
      <div className="grid grid-3">
        {filtered.slice(0, limit).map((n) => <NewsCard key={n.id} n={n} />)}
      </div>
      {filtered.length === 0 && <p className="muted">Nenhuma notícia com esses filtros.</p>}
      {filtered.length > limit && (
        <div className="center" style={{ marginTop: 20 }}>
          <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + PAGE)}>Carregar mais notícias</button>
        </div>
      )}
    </div>
  );
}
