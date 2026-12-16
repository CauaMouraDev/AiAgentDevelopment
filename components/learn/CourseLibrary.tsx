"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LEVELS } from "@/content/indicadores";
import type { Course } from "@/content/cursos";
import { StudyIcon } from "./StudyIcon";
import { QuizCard } from "./QuizCard";
import { useLearned } from "./useLearned";
import { IconOk } from "@/components/brand/Icons";

const KIND_LABEL = { livro: "Livro", "instituição": "Instituição", artigo: "Artigo acadêmico" } as const;

/**
 * Biblioteca de cursos: cartões por curso e um leitor de aulas com navegação,
 * pontos-chave, teste rápido, progresso salvo no navegador e referências.
 * Links com #curso-<id> abrem o curso.
 */
export function CourseLibrary({ courses }: { courses: Course[] }) {
  const id = useId();
  const { done, set, reset } = useLearned();
  const [open, setOpen] = useState<string | null>(null);
  const [lesson, setLesson] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  /** Troca de aula levando o leitor ao início dela (no celular o botão fica no fim do texto). */
  const goTo = (i: number) => {
    setLesson(i);
    requestAnimationFrame(() => {
      const h = title.current;
      if (!h) return;
      if (h.getBoundingClientRect().top < 0) h.scrollIntoView({ block: "start" });
      h.focus({ preventScroll: true });
    });
  };

  const key = (c: Course, li: number) => `aula:${c.id}:${c.lessons[li].id}`;

  useEffect(() => {
    const go = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (!h.startsWith("curso-")) return;
      const c = courses.find((x) => `curso-${x.id}` === h);
      if (c) { setOpen(c.id); setLesson(0); requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" })); }
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [courses]);

  const start = (c: Course) => {
    const firstPending = c.lessons.findIndex((_, i) => !done.has(key(c, i)));
    setOpen(c.id);
    setLesson(firstPending < 0 ? 0 : firstPending);
    history.replaceState(null, "", `#curso-${c.id}`);
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const course = courses.find((c) => c.id === open);
  const totalMin = (c: Course) => c.lessons.reduce((s, l) => s + l.minutes, 0);

  return (
    <div className="courses">
      <div className="course-grid">
        {courses.map((c) => {
          const n = c.lessons.filter((_, i) => done.has(key(c, i))).length;
          const on = c.id === open;
          return (
            <button key={c.id} type="button" className={`course-card${on ? " is-open" : ""}`} style={{ ["--fc" as string]: c.color }}
              aria-expanded={on} aria-controls={`${id}-panel`} onClick={() => start(c)}>
              <span className="course-top">
                <span className="ifold-emblem"><StudyIcon name={c.icon} /></span>
                <span className={`lvl lvl-${c.level}`}>{LEVELS[c.level - 1].short}</span>
              </span>
              <span className="course-title">{c.title}</span>
              <span className="course-sum">{c.summary}</span>
              <span className="course-meta">{c.lessons.length} aulas · {totalMin(c)} min · {c.sources.length} referências</span>
              <span className="ifold-prog" aria-label={`${n} de ${c.lessons.length} aulas concluídas`}><i style={{ width: `${(n / c.lessons.length) * 100}%` }} /></span>
              <span className="course-cta">{n === 0 ? "Começar curso" : n === c.lessons.length ? "Curso concluído · rever" : `Continuar (${n}/${c.lessons.length})`}</span>
            </button>
          );
        })}
      </div>

      <div ref={panel} id={`${id}-panel`} className="course-anchor">
        {course && (() => {
          const L = course.lessons[lesson];
          const isDone = done.has(key(course, lesson));
          const last = lesson === course.lessons.length - 1;
          return (
            <section className="course-panel" style={{ ["--fc" as string]: course.color }} aria-label={`Curso: ${course.title}`}>
              <header className="course-head">
                <span className="ifold-emblem lg"><StudyIcon name={course.icon} /></span>
                <div>
                  <p className="ifold-crumb">Estudos <span aria-hidden>/</span> Cursos <span aria-hidden>/</span> <strong>{course.title}</strong></p>
                  <h3>{course.title}</h3>
                </div>
                <button type="button" className="link-btn course-close" onClick={() => { setOpen(null); history.replaceState(null, "", "#cursos"); }}>Fechar curso</button>
              </header>

              <div className="course-body">
                <nav className="course-nav" aria-label="Aulas do curso">
                  <ol>
                    {course.lessons.map((l, i) => {
                      const d = done.has(key(course, i));
                      return (
                        <li key={l.id}>
                          <button type="button" aria-current={i === lesson ? "step" : undefined} className={`${i === lesson ? "is-on" : ""}${d ? " is-done" : ""}`} onClick={() => goTo(i)}>
                            <span className="cn-n" aria-hidden>{d ? <IconOk className="ok-ico" /> : i + 1}</span>
                            <span>{l.title}<small>{l.minutes} min{d ? " · concluída" : ""}</small></span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                  <button type="button" className="link-btn" onClick={() => reset(course.lessons.map((_, i) => key(course, i)))}>Reiniciar progresso</button>
                </nav>

                <article className="lesson" key={L.id}>
                  <p className="lesson-meta">Aula {lesson + 1} de {course.lessons.length} · {L.minutes} min de leitura</p>
                  <h4 ref={title} tabIndex={-1}>{L.title}</h4>
                  {L.body.map((p, i) => <p key={i}>{p}</p>)}
                  <div className="lesson-points">
                    <strong>Pontos-chave</strong>
                    <ul>{L.points.map((p) => <li key={p}>{p}</li>)}</ul>
                  </div>
                  {L.quiz && <QuizCard key={L.id} quiz={L.quiz} />}
                  {L.ref && <p className="lesson-ref"><span>Base:</span> {L.ref}</p>}
                  <div className="lesson-actions">
                    <button type="button" className="btn btn-ghost" disabled={lesson === 0} onClick={() => goTo(lesson - 1)}>Aula anterior</button>
                    <button type="button" className="btn btn-primary" onClick={() => { set(key(course, lesson), true); if (!last) goTo(lesson + 1); }}>
                      {last ? (isDone ? "Curso concluído" : "Concluir curso") : isDone ? "Próxima aula" : "Concluir aula e avançar"}
                    </button>
                  </div>
                </article>
              </div>

              <details className="course-sources">
                <summary>Referências do curso ({course.sources.length})</summary>
                <ul>
                  {course.sources.map((s) => (
                    <li key={s.title + s.author}>
                      <span className={`src-kind src-${s.kind === "instituição" ? "inst" : s.kind}`}>{KIND_LABEL[s.kind]}</span>
                      {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : <em>{s.title}</em>}
                      <span className="dim"> · {s.author}</span>
                    </li>
                  ))}
                </ul>
                <p className="dim">O texto das aulas é da Monixing e resume ideias das obras e instituições citadas, com fins educativos. Não é recomendação de investimento.</p>
              </details>
            </section>
          );
        })()}
      </div>
    </div>
  );
}
