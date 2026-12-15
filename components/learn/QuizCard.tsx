"use client";

import { useId, useState } from "react";
import type { Quiz } from "@/content/indicadores";

/** Teste rápido com correção e explicação. */
export function QuizCard({ quiz, onCorrect }: { quiz: Quiz; onCorrect?: () => void }) {
  const id = useId();
  const [pick, setPick] = useState<number | null>(null);
  const answered = pick !== null;
  const right = pick === quiz.answer;
  return (
    <div className="quiz" role="group" aria-labelledby={`${id}-q`}>
      <p className="quiz-q" id={`${id}-q`}><span className="quiz-tag">Teste rápido</span>{quiz.q}</p>
      <div className="quiz-opts">
        {quiz.options.map((o, i) => {
          const state = !answered ? "" : i === quiz.answer ? " is-right" : i === pick ? " is-wrong" : " is-dim";
          return (
            <button key={o} type="button" className={`quiz-opt${state}`} disabled={answered}
              onClick={() => { setPick(i); if (i === quiz.answer) onCorrect?.(); }}>
              <span className="quiz-letter" aria-hidden>{String.fromCharCode(65 + i)}</span>{o}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {answered && (
          <div className={`quiz-fb ${right ? "good" : "bad"}`}>
            <strong>{right ? "Correto." : "Não foi dessa vez."}</strong> {quiz.why}
            {!right && <button type="button" className="link-btn" onClick={() => setPick(null)}>Tentar de novo</button>}
          </div>
        )}
      </div>
    </div>
  );
}
