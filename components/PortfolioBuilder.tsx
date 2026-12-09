"use client";

import { useMemo, useState } from "react";
import { fmtBRL } from "@/lib/format";

type Profile = "conservador" | "moderado" | "arrojado";

/** Classes em ordem fixa; a cor acompanha a classe (nunca a posição no ranking). */
const CLASSES = [
  { key: "pos", label: "Liquidez / pós-fixado", color: "var(--viz-1)", hint: "Tesouro Selic, CDBs com liquidez diária" },
  { key: "rf", label: "Renda fixa inflação e prefixada", color: "var(--viz-2)", hint: "Tesouro IPCA+, prefixados, LCI/LCA, debêntures" },
  { key: "acoes", label: "Ações Brasil", color: "var(--viz-3)", hint: "Ações ou ETFs de índice (ex.: BOVA11)" },
  { key: "fiis", label: "Fundos imobiliários", color: "var(--viz-4)", hint: "FIIs de tijolo e de papel" },
  { key: "intl", label: "Internacional", color: "var(--viz-5)", hint: "ETFs/BDRs globais, fundos cambiais" },
  { key: "cripto", label: "Cripto", color: "var(--viz-6)", hint: "Bitcoin/ETH, preferencialmente via ETF" },
] as const;

const MODELS: Record<Profile, number[]> = {
  conservador: [45, 35, 7, 8, 5, 0],
  moderado: [20, 30, 20, 15, 12, 3],
  arrojado: [10, 20, 32, 15, 18, 5],
};

const QUESTIONS = [
  {
    id: "prazo",
    q: "Em quanto tempo você pretende usar a maior parte desse dinheiro?",
    options: [["Menos de 2 anos", 0], ["De 2 a 5 anos", 1], ["Mais de 5 anos", 2]],
  },
  {
    id: "queda",
    q: "Se sua carteira caísse 20% em um mês, o que você faria?",
    options: [["Resgataria tudo", 0], ["Esperaria recuperar", 1], ["Aproveitaria para aportar mais", 2]],
  },
  {
    id: "experiencia",
    q: "Qual sua experiência com investimentos de renda variável?",
    options: [["Nenhuma", 0], ["Alguma (ações/FIIs)", 1], ["Invisto há anos", 2]],
  },
  {
    id: "objetivo",
    q: "Qual é o objetivo principal?",
    options: [["Preservar o patrimônio", 0], ["Equilibrar segurança e crescimento", 1], ["Crescimento no longo prazo", 2]],
  },
] as const;

export function PortfolioBuilder() {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [hasReserve, setHasReserve] = useState<boolean | null>(null);
  const [amount, setAmount] = useState(10000);

  const done = QUESTIONS.every((q) => answers[q.id] !== undefined);
  const profile: Profile | null = useMemo(() => {
    if (!done) return null;
    const score = QUESTIONS.reduce((s, q) => s + answers[q.id], 0);
    // Prazo curto limita o risco independentemente das outras respostas.
    if (answers.prazo === 0 || score <= 3) return "conservador";
    return score <= 6 ? "moderado" : "arrojado";
  }, [answers, done]);

  // Regras que valem acima do perfil:
  // - prazo menor que 2 anos: sem renda variável (não dá tempo de recuperar uma queda);
  // - sem reserva de emergência: a parte de renda variável vai primeiro para a reserva (liquidez diária).
  const noVariable = answers.prazo === 0 || hasReserve === false;
  const weights = profile
    ? noVariable
      ? (() => {
          const m = MODELS[profile];
          const variable = m[2] + m[3] + m[4] + m[5];
          return answers.prazo === 0 ? [m[0] + m[1] + variable - 40, 40, 0, 0, 0, 0] : [m[0] + variable, m[1], 0, 0, 0, 0];
        })()
      : MODELS[profile]
    : null;

  return (
    <div className="split">
      <div className="card">
        <h2 className="h3">Seu perfil</h2>
        {QUESTIONS.map((q) => (
          <div className="field" key={q.id}>
            <label>{q.q}</label>
            <div className="choice-group">
              {q.options.map(([label, v]) => (
                <button key={label} type="button" className="choice" aria-pressed={answers[q.id] === v}
                  onClick={() => setAnswers((a) => ({ ...a, [q.id]: v }))}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="field">
          <label>Você já tem reserva de emergência (3 a 6 meses de gastos)?</label>
          <div className="choice-group">
            <button type="button" className="choice" aria-pressed={hasReserve === true} onClick={() => setHasReserve(true)}>Sim</button>
            <button type="button" className="choice" aria-pressed={hasReserve === false} onClick={() => setHasReserve(false)}>Ainda não</button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="pb-amount">Quanto pretende investir (R$)</label>
          <input id="pb-amount" type="number" min={0} step={100} value={amount}
            onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} />
        </div>
      </div>

      <div className="card">
        {!profile || !weights ? (
          <>
            <h2 className="h3">Carteira de referência</h2>
            <p className="muted">Responda às perguntas ao lado para ver uma alocação de referência para o seu perfil.</p>
          </>
        ) : (
          <>
            <span className="tag" style={{ textTransform: "capitalize" }}>Perfil {profile}</span>
            <h2 className="h3" style={{ marginTop: 10 }}>Alocação de referência</h2>
            {hasReserve === false && (
              <p className="notice" style={{ margin: "10px 0" }}>
                Antes de investir em renda variável, a prioridade é montar a reserva de emergência em um investimento
                de liquidez diária e baixo risco (Tesouro Selic ou CDB 100% do CDI com liquidez diária). Por isso a
                alocação abaixo deixa a renda variável de fora até a reserva estar pronta.
              </p>
            )}
            {answers.prazo === 0 && hasReserve !== false && (
              <p className="notice" style={{ margin: "10px 0" }}>
                Para usar o dinheiro em menos de 2 anos, a referência fica só em renda fixa: ações, FIIs e cripto
                podem estar em queda justamente quando você precisar resgatar.
              </p>
            )}
            <div className="alloc-bar" role="img"
              aria-label={CLASSES.map((c, i) => `${c.label} ${weights[i]}%`).join(", ")}>
              {CLASSES.map((c, i) => weights[i] > 0 && (
                <div key={c.key} className="alloc-seg" style={{ width: `${weights[i]}%`, background: c.color }}
                  title={`${c.label}: ${weights[i]}%`} />
              ))}
            </div>
            <div className="legend" style={{ marginBottom: 16 }}>
              {CLASSES.map((c, i) => weights[i] > 0 && (
                <span key={c.key} className="legend-item"><span className="swatch" style={{ background: c.color }} />{c.label}</span>
              ))}
            </div>
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Carteira de referência">
              <table>
                <thead>
                  <tr><th>Classe</th><th className="num">%</th><th className="num">Valor</th></tr>
                </thead>
                <tbody>
                  {CLASSES.map((c, i) => (
                    <tr key={c.key}>
                      <td>
                        <span className="legend-item"><span className="swatch" style={{ background: c.color }} />{c.label}</span>
                        <div className="dim">{c.hint}</div>
                      </td>
                      <td className="num">{weights[i]}%</td>
                      <td className="num">{fmtBRL((amount * weights[i]) / 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="dim" style={{ marginTop: 14 }}>
              Modelo educacional de referência, não uma recomendação individual. A alocação ideal depende da sua renda,
              objetivos, impostos e patrimônio. Fale com um consultor Monixing para um plano personalizado.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
