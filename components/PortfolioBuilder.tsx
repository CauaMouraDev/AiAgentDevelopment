"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { IconOk } from "@/components/brand/Icons";
import { supabaseBrowser } from "@/lib/supabase/client";
import { loadProfile, saveProfile } from "@/lib/investorProfile";
import { fmtBRL, fmtBRLCompact } from "@/lib/format";
import { FALLBACK_RATES } from "@/lib/finance";
import { useMoneyInput } from "@/components/useMoneyInput";
import {
  CLASSES, EXPERIENCE_OPTIONS, PROFILES, assumptions, experienceLevel, buildPortfolio, portfolioStats, project, requiredMonthly,
  type Answers, type Built, type ClassKey,
} from "@/lib/portfolio";

type Multi = { key: keyof Answers; q: string; help?: string; multi: Array<[string, number]> };
type Choice = { key: keyof Answers; q: string; help?: string; options: Array<[string, number | boolean]> };
type Money = { key: keyof Answers; q: string; help?: string; money: true; min?: number };
type Range = { key: keyof Answers; q: string; help?: string; range: [number, number] };
type Question = Choice | Money | Range | Multi;

const STEPS: Array<{ title: string; intro: string; questions: Question[] }> = [
  {
    title: "Situação financeira",
    intro: "Sua capacidade de correr risco depende da vida real: renda, gastos, reserva e dívidas.",
    questions: [
      { key: "idade", q: "Qual é a sua idade?", options: [["Até 24", 0], ["25 a 34", 1], ["35 a 49", 2], ["50 a 64", 3], ["65 ou mais", 4]] },
      { key: "renda", q: "Renda mensal líquida (R$)", help: "Somando salário, pró-labore e outras rendas, já sem impostos.", money: true },
      { key: "gastos", q: "Gastos mensais (R$)", help: "Moradia, contas, alimentação, transporte, escola etc.", money: true },
      { key: "estabilidade", q: "Como é a sua renda?", options: [["Instável / autônomo", 0], ["Variável / empresário", 1], ["CLT", 2], ["Servidor ou aposentado", 3]] },
      { key: "dependentes", q: "Quantas pessoas dependem da sua renda?", options: [["Nenhuma", 0], ["Uma", 1], ["Duas ou mais", 2]] },
      { key: "reserva", q: "Quanto você já tem guardado como reserva de emergência (R$)?", help: "Dinheiro com resgate imediato e baixo risco.", money: true },
      { key: "dividas", q: "Você tem dívidas?", options: [["Nenhuma", 0], ["Financiamento em dia", 1], ["Cartão, cheque especial ou empréstimo pessoal", 2]] },
    ],
  },
  {
    title: "Objetivo e prazo",
    intro: "O prazo é o fator que mais muda a carteira: quanto mais tempo, mais espaço para a renda variável.",
    questions: [
      { key: "objetivo", q: "Qual é o objetivo principal deste dinheiro?", options: [["Segurança / reserva", 0], ["Comprar um bem (imóvel, carro)", 1], ["Renda passiva", 2], ["Aposentadoria", 3], ["Fazer o patrimônio crescer", 4]] },
      { key: "prazo", q: "Em quantos anos você vai precisar da maior parte do dinheiro?", range: [1, 40] },
      { key: "inicial", q: "Quanto você vai investir agora (R$)?", money: true },
      { key: "aporte", q: "Quanto pretende aportar por mês (R$)?", money: true },
      { key: "meta", q: "Tem um valor-meta ao fim do prazo? (R$, opcional)", help: "Em reais de hoje: corrigimos pela inflação até o fim do prazo. Deixe 0 se não tiver uma meta definida.", money: true },
      { key: "resgates", q: "Vai precisar resgatar parte do dinheiro antes do prazo?", options: [["Não", 0], ["Talvez uma parte", 1], ["Sim, com frequência", 2]] },
    ],
  },
  {
    title: "Tolerância a risco",
    intro: "Aqui não há resposta certa: o que importa é como você reagiria de verdade.",
    questions: [
      { key: "queda", q: "Se sua carteira caísse 20% em um mês, o que você faria?", options: [["Venderia tudo", 0], ["Venderia uma parte", 1], ["Esperaria recuperar", 2], ["Aportaria mais", 3]] },
      { key: "perdaMax", q: "Qual a maior queda temporária em 12 meses que você aceitaria?", options: [["Nenhuma", 0], ["Até 5%", 1], ["Até 10%", 2], ["Até 20%", 3], ["Mais de 20%", 4]] },
      { key: "cenario", q: "Para R$ 10 mil investidos por 1 ano, qual cenário prefere?", help: "Valores hipotéticos, só para comparar atitudes.",
        options: [["Ganho certo de R$ 900", 0], ["Entre −R$ 500 e +R$ 2.000", 1], ["Entre −R$ 2.500 e +R$ 4.500", 2]] },
      { key: "experiencias", q: "Em que você já investiu?", help: "Marque todas as opções que se aplicam.", multi: EXPERIENCE_OPTIONS },
      { key: "conhecimento", q: "Como você avalia seu conhecimento sobre investimentos?", options: [["Iniciante", 0], ["Intermediário", 1], ["Avançado", 2]] },
    ],
  },
  {
    title: "Preferências",
    intro: "Ajustes finos que mudam a composição sem mudar o seu perfil.",
    questions: [
      { key: "rendaMensal", q: "Prefere receber renda recorrente (FIIs, dividendos)?", options: [["Sim", true], ["Não", false]] },
      { key: "isencao", q: "Quer priorizar investimentos isentos de IR?", options: [["Sim", true], ["Indiferente", false]] },
      { key: "exterior", q: "Aceita investir no exterior (dólar)?", options: [["Sim", true], ["Não", false]] },
      { key: "cripto", q: "Aceita uma pequena parcela em cripto?", options: [["Sim", true], ["Não", false]] },
    ],
  },
];

const DEFAULTS: Partial<Answers> = { renda: 8000, gastos: 5000, reserva: 0, prazo: 8, inicial: 20000, aporte: 1000, meta: 0 };
const ALL_KEYS = STEPS.flatMap((s) => s.questions.map((q) => q.key));
const RISK = ["", "Muito baixo", "Baixo", "Médio", "Alto", "Muito alto"];
const OBJ = ["segurança / reserva", "compra de um bem", "renda passiva", "aposentadoria", "crescimento do patrimônio"];

export function PortfolioBuilder({ cdi, ipca }: { cdi?: number | null; ipca?: number | null }) {
  const CDI = cdi ?? FALLBACK_RATES.cdi, IPCA = ipca ?? FALLBACK_RATES.ipca;
  const id = useId();
  const [ans, setAns] = useState<Partial<Answers>>(DEFAULTS);
  const [step, setStep] = useState(0);
  const [showResult, setShowResult] = useState(false);
  // Conta: null = não sabemos ainda; "" = visitante; id = logado
  const [userId, setUserId] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Se a pessoa está logada e já salvou um perfil, reabre o estudo com as respostas dela
  useEffect(() => {
    const sb = supabaseBrowser();
    if (!sb) { setUserId(""); return; }
    let alive = true;
    (async () => {
      const { data } = await sb.auth.getUser();
      if (!alive) return;
      const uid = data.user?.id ?? "";
      setUserId(uid);
      if (!uid) return;
      const saved = await loadProfile(sb, uid);
      if (!alive || !saved) return;
      setAns(saved.answers);
      setSavedAt(saved.updated_at);
      setStep(STEPS.length - 1);
      setShowResult(true);
    })();
    return () => { alive = false; };
  }, []);

  const set = (k: keyof Answers, v: number | boolean) => { setAns((a) => ({ ...a, [k]: v })); setDirty(true); setSaveMsg(null); };

  async function persist() {
    const sb = supabaseBrowser();
    if (!sb || !userId || !result) return;
    setSaving(true);
    const { error } = await saveProfile(sb, userId, result.a, result.b);
    setSaving(false);
    if (error) { setSaveMsg({ ok: false, text: "Não foi possível salvar agora. Tente novamente." }); return; }
    setSavedAt(new Date().toISOString());
    setDirty(false);
    setSaveMsg({ ok: true, text: "Perfil salvo na sua conta." });
  }
  const answered = (q: Question) => ("multi" in q ? Number(ans[q.key] ?? 0) > 0 : ans[q.key] !== undefined && ans[q.key] !== null);
  const toggle = (k: keyof Answers, bit: number) => {
    const mask = Number(ans[k] ?? 0) ^ (1 << bit);
    setAns((a) => ({ ...a, [k]: mask || undefined, experiencia: experienceLevel(mask) }));
    setDirty(true); setSaveMsg(null);
  };
  const stepDone = (i: number) => STEPS[i].questions.every(answered);
  const total = ALL_KEYS.length;
  const filled = STEPS.flatMap((st) => st.questions).filter(answered).length;
  const complete = filled === total;

  const result = useMemo(() => {
    if (!complete) return null;
    const a = ans as Answers;
    const b = buildPortfolio(a);
    const stats = portfolioStats(b.weights, CDI, IPCA);
    // Meta digitada em reais de hoje; a projeção é nominal, então a meta é corrigida pelo IPCA até o fim do prazo
    const goal = a.meta * Math.pow(1 + IPCA / 100, a.prazo);
    const skip = Math.max(0, b.reserve.gap - b.reserve.fromInitial);
    const proj = project(b.investable, a.aporte, a.prazo, stats.ret, stats.vol, goal, 600, skip);
    const need = a.meta > 0 ? requiredMonthly(goal, b.investable, a.prazo, stats.ret) : null;
    const income = b.subs.reduce((s, x) => s + (x.pct / 100) * x.income, 0);
    const exempt = b.subs.filter((x) => x.exempt).reduce((s, x) => s + x.pct, 0);
    const liquid = b.subs.filter((x) => /^D\+[0-2]/.test(x.liquidity)).reduce((s, x) => s + x.pct, 0);
    return { a, b, stats, proj, need, income, exempt, liquid, goal, skip };
  }, [ans, complete, CDI, IPCA]);

  const current = STEPS[step];

  return (
    <div className="pb">
      <div className="card pb-quiz">
        <div className="pb-progress" aria-hidden>
          <div style={{ width: `${(filled / total) * 100}%` }} />
        </div>
        <ol className="pb-steps" aria-label="Etapas do questionário">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <button type="button" className={`pb-step${i === step ? " is-on" : ""}${stepDone(i) ? " is-done" : ""}`}
                aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)}>
                <span className="pb-step-n">{stepDone(i) ? <IconOk className="ok-ico" /> : i + 1}</span>{s.title}
              </button>
            </li>
          ))}
        </ol>
        <div className="pb-stepbody" key={step}>
        <h2 className="h3">{current.title}</h2>
        <p className="muted">{current.intro}</p>

        {current.questions.map((q) => {
          const qid = `${id}-${q.key}`;
          return (
            <div className="field pb-q" key={q.key} role="group" aria-labelledby={`${qid}-l`}>
              <label id={`${qid}-l`} htmlFor={"money" in q || "range" in q ? qid : undefined}>{q.q}</label>
              {q.help && <small className="dim pb-help">{q.help}</small>}
              {"options" in q && (
                <div className="choice-group">
                  {q.options.map(([label, v]) => (
                    <button key={label} type="button" className="choice" aria-pressed={ans[q.key] === v} onClick={() => set(q.key, v)}>{label}</button>
                  ))}
                </div>
              )}
              {"multi" in q && (
                <div className="choice-group">
                  {q.multi.map(([label], i) => {
                    const on = (Number(ans[q.key] ?? 0) & (1 << i)) !== 0;
                    return <button key={label} type="button" className="choice choice-multi" aria-pressed={on} onClick={() => toggle(q.key, i)}>
                      <span className="choice-box" aria-hidden>{on ? <IconOk className="ok-ico" /> : null}</span>{label}</button>;
                  })}
                </div>
              )}
              {"money" in q && (
                <div className="pb-money">
                  <span aria-hidden>R$</span>
                  <PbMoney id={qid} value={Number(ans[q.key] ?? 0)} onChange={(v) => set(q.key, v)} />
                </div>
              )}
              {"range" in q && (
                <div className="pb-range">
                  <input id={qid} type="range" min={q.range[0]} max={q.range[1]} value={Number(ans[q.key] ?? q.range[0])}
                    onChange={(e) => set(q.key, Number(e.target.value))} aria-valuetext={`${ans[q.key]} anos`} />
                  <output htmlFor={qid}>{Number(ans[q.key])} {ans[q.key] === 1 ? "ano" : "anos"}</output>
                </div>
              )}
            </div>
          );
        })}
        </div>

        <div className="pb-nav">
          <button type="button" className="btn btn-ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>Voltar</button>
          {step < STEPS.length - 1 ? (
            <button type="button" className="btn btn-primary" onClick={() => setStep((s) => s + 1)}>Próxima etapa</button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={!complete}
              onClick={() => { setShowResult(true); requestAnimationFrame(() => document.getElementById(`${id}-dash`)?.scrollIntoView({ block: "start" })); }}>
              {complete ? "Ver meu estudo e minha carteira" : `Faltam ${total - filled} respostas`}
            </button>
          )}
        </div>
      </div>

      {showResult && result && (
        <>
          <SaveBar userId={userId} savedAt={savedAt} dirty={dirty} saving={saving} msg={saveMsg} onSave={persist} />
          <Dashboard id={`${id}-dash`} r={result} cdi={CDI} ipca={IPCA} />
        </>
      )}
    </div>
  );
}

type R = {
  a: Answers; b: Built; stats: ReturnType<typeof portfolioStats>; proj: ReturnType<typeof project>;
  need: number | null; income: number; exempt: number; liquid: number; goal: number; skip: number;
};

function Dashboard({ id, r, cdi, ipca }: { id: string; r: R; cdi: number; ipca: number }) {
  const { a, b, stats, proj, need, income, exempt, liquid, goal, skip } = r;
  const deflate = (v: number) => v / Math.pow(1 + ipca / 100, a.prazo);
  const prof = PROFILES.find((p) => p.id === b.profile)!;
  const profIdx = PROFILES.findIndex((p) => p.id === b.profile);
  const last = proj.rows[proj.rows.length - 1];
  const worst = stats.ret - 2 * stats.vol;
  const sobra = a.renda - a.gastos;
  const as = assumptions(cdi, ipca);
  const capital = b.investable;
  // Sem capital inicial: usa o primeiro ano em que a carteira já tem dinheiro (os aportes podem ir antes para a reserva)
  const firstRow = proj.rows.find((x) => x.year > 0 && x.p50 > 0);
  const base = capital > 0 ? capital : firstRow?.p50 ?? 0;
  const baseLbl = capital > 0 ? fmtBRL(capital) : firstRow ? `${fmtBRL(base)} (patrimônio previsto em ${firstRow.year} ${firstRow.year === 1 ? "ano" : "anos"})` : "";
  const steps: string[] = [];
  if (a.dividas === 2) steps.push("Quite primeiro as dívidas caras (cartão, cheque especial, empréstimo pessoal): os juros delas superam qualquer investimento.");
  if (b.reserve.gap > 0) steps.push(`Complete a reserva de emergência: faltam ${fmtBRL(b.reserve.gap)} (meta de ${fmtBRL(b.reserve.target)}). ${fmtBRL(b.reserve.fromInitial)} do valor inicial vão para ela${b.reserve.monthsToFill ? ` e o restante sai dos aportes em cerca de ${b.reserve.monthsToFill} ${b.reserve.monthsToFill === 1 ? "mês" : "meses"}` : ""}.`);
  if (capital > 0) steps.push(`Invista ${fmtBRL(capital)} conforme a tabela, começando pela renda fixa e entrando na renda variável em 3 a 6 parcelas mensais.`);
  else steps.push("Todo o valor inicial vai para a reserva de emergência; a carteira começa a ser montada com os aportes mensais, seguindo os percentuais da tabela.");
  if (a.aporte > 0) steps.push(`Divida o aporte mensal de ${fmtBRL(a.aporte)} pelos mesmos percentuais (coluna “Aporte/mês”) ou use-o para corrigir a classe que ficou abaixo do alvo.`);
  steps.push("Rebalanceie a cada 6 meses ou quando uma classe se afastar mais de 5 pontos percentuais do alvo.");
  steps.push("Refaça este estudo quando mudar renda, objetivo, prazo ou composição da família.");

  return (
    <section id={id} className="pb-dash" aria-label="Estudo de perfil e carteira">
      <div className="pb-dash-head">
        <div>
          <span className="eyebrow">Estudo de caso</span>
          <h2>Perfil {prof.label}</h2>
          <p className="muted">
            Objetivo de {OBJ[a.objetivo]} em {a.prazo} {a.prazo === 1 ? "ano" : "anos"}. Pontuação final {b.score}/100, combinando a
            capacidade de correr risco ({b.capacity}/100) com a sua tolerância declarada ({b.tolerance}/100).
          </p>
        </div>
        <ProfileScale index={profIdx} />
      </div>

      <div className="pb-kpis">
        <Kpi label="Retorno esperado" value={`${stats.ret.toFixed(1).replace(".", ",")}% a.a.`} foot={`≈ ${(((1 + stats.ret / 100) / (1 + ipca / 100) - 1) * 100).toFixed(1).replace(".", ",")}% acima da inflação (bruto)`} />
        <Kpi label="Volatilidade estimada" value={`${stats.vol.toFixed(1).replace(".", ",")}% a.a.`} foot="Oscilação típica em um ano" />
        <Kpi label="Ano ruim (≈ 1 em 40)" value={`${worst >= 0 ? "+" : ""}${worst.toFixed(1).replace(".", ",")}%`} foot={base > 0 ? `Em ${baseLbl}: ${fmtBRL((base * worst) / 100)}` : "A carteira começa depois de completar a reserva"} tone={worst < 0 ? "down" : "up"} />
        <Kpi label={`Patrimônio em ${a.prazo} ${a.prazo === 1 ? "ano" : "anos"}`} value={fmtBRLCompact(last.p50)} foot={`Cenário mediano · ≈ ${fmtBRLCompact(deflate(last.p50))} em reais de hoje · investido ${fmtBRLCompact(proj.invested)}`} />
        <Kpi label="Renda passiva estimada" value={`${fmtBRL((base * income) / 12)}/mês`} foot={base > 0 ? `${(income * 100).toFixed(1).replace(".", ",")}% a.a. sobre ${baseLbl}` : `${(income * 100).toFixed(1).replace(".", ",")}% a.a. sobre o valor da carteira`} />
        <Kpi label="Isento de IR" value={`${exempt.toFixed(0)}%`} foot={`Liquidez em até D+2: ${liquid.toFixed(0)}%`} />
      </div>

      {(b.rules.length > 0 || sobra < a.aporte) && (
        <div className="pb-alerts">
          {sobra < a.aporte && <p className="notice">O aporte mensal ({fmtBRL(a.aporte)}) é maior que a sobra do orçamento ({fmtBRL(Math.max(0, sobra))}). Revise o valor para não precisar resgatar depois.</p>}
          {b.rules.map((t) => <p key={t} className="notice notice-info">{t}</p>)}
        </div>
      )}

      <div className="pb-grid">
        <div className="card">
          <h3>Alocação por classe</h3>
          <Donut weights={b.weights} />
        </div>
        <div className="card">
          <h3>Capacidade × tolerância</h3>
          <Meter label="Capacidade de correr risco" value={b.capacity} help="Prazo, idade, renda, dependentes, reserva e dívidas" />
          <Meter label="Tolerância declarada" value={b.tolerance} help="Reação a quedas, perda aceita, cenário e experiência" />
          <Meter label="Perfil final" value={b.score} help="A capacidade limita a tolerância" strong />
          <h3 style={{ marginTop: 18 }}>Reserva de emergência</h3>
          <Meter label={`${fmtBRL(Math.min(a.reserva + b.reserve.fromInitial, b.reserve.target))} de ${fmtBRL(b.reserve.target)}`}
            value={b.reserve.target ? Math.min(100, ((a.reserva + b.reserve.fromInitial) / b.reserve.target) * 100) : 100}
            help={`${a.estabilidade >= 2 ? 6 : 12} meses de gastos${a.dependentes ? ` + ${a.dependentes} por dependente` : ""}`} pct />
        </div>
      </div>

      <div className="card pb-proj">
        <h3>Projeção do patrimônio da carteira</h3>
        <p className="dim">600 simulações com as premissas abaixo, em valores nominais e sem descontar IR. A faixa vai do cenário pessimista (10% piores) ao otimista (10% melhores).{skip > 0 ? ` Os primeiros ${fmtBRL(skip)} dos aportes completam a reserva e não entram na carteira.` : ""}</p>
        <ul className="pb-chart-key" aria-hidden>
          <li><i className="k-band" />Faixa 10%–90%</li><li><i className="k-med" />Mediano</li><li><i className="k-inv" />Total investido</li>
          {a.meta > 0 && <li><i className="k-goal" />Meta</li>}
        </ul>
        <ProjectionChart rows={proj.rows} invested={(y) => capital + Math.max(0, a.aporte * 12 * y - skip)} goal={goal} />
        <div className="pb-proj-foot">
          <span>Pessimista: <strong>{fmtBRL(last.p10)}</strong></span>
          <span>Mediano: <strong>{fmtBRL(last.p50)}</strong></span>
          <span>Otimista: <strong>{fmtBRL(last.p90)}</strong></span>
          {proj.prob !== null && <span>Chance de atingir a meta de {fmtBRL(a.meta)} em reais de hoje ({fmtBRL(goal)} corrigida pelo IPCA de {ipca.toFixed(2).replace(".", ",")}% a.a.): <strong>{Math.round(proj.prob * 100)}%</strong></span>}
          {need !== null && need > 0 && <span>Aporte para a meta no cenário mediano: <strong>{fmtBRL(need)}/mês</strong>{skip > 0 ? " depois de completar a reserva" : ""}</span>}
        </div>
      </div>

      <div className="card">
        <h3>Carteira detalhada</h3>
        <p className="dim">Tipos de produto e exemplos são educacionais. Escolha emissores, vencimentos e taxas com cuidado; os tickers são só referências de produtos amplos, não indicação de compra.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Carteira detalhada">
          <table className="pb-table">
            <thead>
              <tr><th>Investimento</th><th className="num">%</th><th className="num">Valor</th><th className="num">Aporte/mês</th><th>Risco</th><th>Liquidez</th><th>Imposto</th></tr>
            </thead>
            <tbody>
              {CLASSES.filter((c) => b.weights[c.key] > 0).map((c) => (
                <ClassRows key={c.key} cls={c.key} label={c.label} color={c.color} weight={b.weights[c.key]} subs={b.subs} capital={capital} aporte={a.aporte} />
              ))}
            </tbody>
            <tfoot>
              <tr><th>Total</th><th className="num">100%</th><th className="num">{fmtBRL(capital)}</th><th className="num">{fmtBRL(a.aporte)}</th><th colSpan={3} /></tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="pb-grid">
        <div className="card">
          <h3>Plano de ação</h3>
          <ol className="pb-plan">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </div>
        <div className="card">
          <h3>Bandas de rebalanceamento</h3>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Bandas de rebalanceamento">
            <table>
              <thead><tr><th>Classe</th><th className="num">Mín.</th><th className="num">Alvo</th><th className="num">Máx.</th></tr></thead>
              <tbody>
                {CLASSES.filter((c) => b.weights[c.key] > 0).map((c) => {
                  const w = b.weights[c.key], band = w >= 20 ? 5 : w >= 8 ? 3 : 1;
                  return <tr key={c.key}><td><span className="legend-item"><span className="swatch" style={{ background: c.color }} />{c.label}</span></td>
                    <td className="num">{Math.max(0, w - band).toFixed(0)}%</td><td className="num">{w.toFixed(1).replace(".", ",")}%</td><td className="num">{(w + band).toFixed(0)}%</td></tr>;
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <details className="card pb-assume">
        <summary>Premissas usadas nas contas</summary>
        <p className="dim">Hipóteses de longo prazo, nominais e brutas, a partir do CDI de {cdi.toFixed(2).replace(".", ",")}% e do IPCA de {ipca.toFixed(2).replace(".", ",")}%. Não são promessa de rentabilidade; resultados passados não garantem resultados futuros.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Premissas">
          <table>
            <thead><tr><th>Classe</th><th className="num">Retorno esperado</th><th className="num">Volatilidade</th></tr></thead>
            <tbody>{CLASSES.map((c) => <tr key={c.key}><td>{c.label}</td><td className="num">{as[c.key].ret.toFixed(1).replace(".", ",")}% a.a.</td><td className="num">{as[c.key].vol.toFixed(1).replace(".", ",")}%</td></tr>)}</tbody>
          </table>
        </div>
      </details>

      <p className="dim">
        Estudo educacional de referência, gerado a partir das suas respostas. Não é recomendação individual de investimento nem
        consultoria (Resolução CVM 19/2021). Para um plano com análise de impostos, previdência, seguros e patrimônio, fale com um
        consultor Monixing.
      </p>
    </section>
  );
}

function ClassRows({ cls, label, color, weight, subs, capital, aporte }: { cls: ClassKey; label: string; color: string; weight: number; subs: Array<{ cls: ClassKey; id: string; name: string; examples: string; pct: number; risk: number; liquidity: string; tax: string; why: string }>; capital: number; aporte: number }) {
  const mine = subs.filter((s) => s.cls === cls);
  return (
    <>
      <tr className="pb-class-row">
        <th scope="rowgroup" colSpan={1}><span className="legend-item"><span className="swatch" style={{ background: color }} />{label}</span></th>
        <th className="num">{weight.toFixed(1).replace(".", ",")}%</th>
        <th className="num">{fmtBRL((capital * weight) / 100)}</th>
        <th className="num">{fmtBRL((aporte * weight) / 100)}</th>
        <th colSpan={3} />
      </tr>
      {mine.map((s) => (
        <tr key={s.id}>
          <td className="pb-sub">
            <strong>{s.name}</strong>
            <div className="dim">{s.examples}</div>
            <div className="dim pb-why">{s.why}</div>
          </td>
          <td className="num">{s.pct.toFixed(1).replace(".", ",")}%</td>
          <td className="num">{fmtBRL((capital * s.pct) / 100)}</td>
          <td className="num">{fmtBRL((aporte * s.pct) / 100)}</td>
          <td><span className={`pb-risk r${s.risk}`} title={RISK[s.risk]}><i style={{ width: `${s.risk * 20}%` }} /></span><span className="sr-only">{RISK[s.risk]}</span><span className="dim pb-risk-l">{RISK[s.risk]}</span></td>
          <td className="dim">{s.liquidity}</td>
          <td className="dim">{s.tax}</td>
        </tr>
      ))}
    </>
  );
}

function SaveBar({ userId, savedAt, dirty, saving, msg, onSave }: {
  userId: string | null; savedAt: string | null; dirty: boolean; saving: boolean; msg: { ok: boolean; text: string } | null; onSave: () => void;
}) {
  if (userId === null) return null;
  const when = savedAt ? new Date(savedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null;
  return (
    <div className="card pb-save" role="region" aria-label="Salvar perfil na conta">
      {userId ? (
        <>
          <div>
            <strong>{when && !dirty ? `Perfil salvo na sua conta em ${when}` : "Salvar este estudo na sua conta"}</strong>
            <p className="dim">
              Guardamos suas respostas (situação financeira, objetivo e preferências) e o perfil calculado para você reabrir
              depois. Só você acessa; dá para apagar a qualquer momento em <Link href="/conta">Minha conta</Link>.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={onSave} disabled={saving || (!!savedAt && !dirty)}>
            {saving ? "Salvando..." : savedAt ? (dirty ? "Atualizar na minha conta" : "Salvo") : "Salvar na minha conta"}
          </button>
        </>
      ) : (
        <>
          <div>
            <strong>Quer guardar este estudo?</strong>
            <p className="dim">Entre ou crie uma conta grátis para salvar seu perfil de investidor e suas preferências.</p>
          </div>
          <Link className="btn btn-ghost" href="/entrar?next=/carteira">Entrar para salvar</Link>
        </>
      )}
      <p role="status" aria-live="polite" className={`pb-save-msg ${msg ? (msg.ok ? "up" : "down") : "sr-only"}`}>{msg?.text ?? ""}</p>
    </div>
  );
}

function Kpi({ label, value, foot, tone }: { label: string; value: string; foot?: string; tone?: "up" | "down" }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className={`stat-value pb-kpi-v ${tone ?? ""}`}>{value}</div>
      {foot && <div className="stat-foot">{foot}</div>}
    </div>
  );
}

function ProfileScale({ index }: { index: number }) {
  return (
    <ol className="pb-scale" aria-label={`Perfil ${PROFILES[index].label}, ${index + 1} de ${PROFILES.length}`}>
      {PROFILES.map((p, i) => <li key={p.id} className={i === index ? "is-on" : i < index ? "is-past" : ""}><span>{p.label}</span></li>)}
    </ol>
  );
}

function Meter({ label, value, help, strong, pct }: { label: string; value: number; help: string; strong?: boolean; pct?: boolean }) {
  return (
    <div className={`pb-meter${strong ? " is-strong" : ""}`}>
      <div className="pb-meter-top"><span>{label}</span><strong>{Math.round(value)}{pct ? "%" : "/100"}</strong></div>
      <div className="pb-meter-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-label={label}><i style={{ width: `${Math.min(100, value)}%` }} /></div>
      <small className="dim">{help}</small>
    </div>
  );
}

function Donut({ weights }: { weights: Record<ClassKey, number> }) {
  const R = 70, C = 2 * Math.PI * R;
  let off = 0;
  const segs = CLASSES.filter((c) => weights[c.key] > 0).map((c) => {
    const len = (weights[c.key] / 100) * C;
    const s = { ...c, len, off, w: weights[c.key] };
    off += len;
    return s;
  });
  return (
    <div className="pb-donut">
      <svg viewBox="0 0 180 180" role="img" aria-label={segs.map((s) => `${s.label} ${s.w}%`).join(", ")}>
        <circle cx="90" cy="90" r={R} fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="26" />
        {segs.map((s) => (
          <circle key={s.key} cx="90" cy="90" r={R} fill="none" stroke={s.color} strokeWidth="26"
            strokeDasharray={`${Math.max(0, s.len - 1.5)} ${C}`} strokeDashoffset={-s.off} transform="rotate(-90 90 90)" />
        ))}
        <text x="90" y="86" textAnchor="middle" className="pb-donut-t">Renda variável</text>
        <text x="90" y="108" textAnchor="middle" className="pb-donut-v">
          {(weights.acoes + weights.fiis + weights.intl + weights.cripto).toFixed(0)}%
        </text>
      </svg>
      <ul className="pb-donut-legend">
        {segs.map((s) => <li key={s.key}><span className="swatch" style={{ background: s.color }} />{s.label}<strong>{s.w.toFixed(1).replace(".", ",")}%</strong></li>)}
      </ul>
    </div>
  );
}

function ProjectionChart({ rows, invested, goal }: { rows: Array<{ year: number; p10: number; p50: number; p90: number }>; invested: (y: number) => number; goal: number }) {
  const W = 640, H = 240, P = { l: 84, r: 12, t: 22, b: 26 };
  const maxY = Math.max(...rows.map((r) => r.p90), goal, 1);
  const n = rows.length - 1 || 1;
  const x = (i: number) => P.l + (i / n) * (W - P.l - P.r);
  const y = (v: number) => H - P.b - (v / maxY) * (H - P.t - P.b);
  const line = (f: (r: (typeof rows)[number]) => number) => rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(f(r)).toFixed(1)}`).join("");
  const band = `${line((r) => r.p90)}${rows.slice().reverse().map((r, i) => `L${x(rows.length - 1 - i).toFixed(1)},${y(r.p10).toFixed(1)}`).join("")}Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * maxY);
  const xt = rows.filter((_, i) => rows.length <= 11 || i % Math.ceil(rows.length / 8) === 0 || i === rows.length - 1);
  return (
    <svg className="pb-chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Projeção: em ${rows[rows.length - 1].year} anos, cenário mediano ${fmtBRL(rows[rows.length - 1].p50)}, pessimista ${fmtBRL(rows[rows.length - 1].p10)}, otimista ${fmtBRL(rows[rows.length - 1].p90)}.`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="pb-grid-l" />
          <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="pb-axis">{fmtBRLCompact(t)}</text>
        </g>
      ))}
      {xt.map((r) => <text key={r.year} x={x(r.year)} y={H - 6} textAnchor="middle" className="pb-axis">{r.year}a</text>)}
      <path d={band} className="pb-band" />
      <path d={rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(invested(r.year)).toFixed(1)}`).join("")} className="pb-inv" />
      <path d={line((r) => r.p50)} className="pb-med" />
      {goal > 0 && goal <= maxY && <>
        <line x1={P.l} x2={W - P.r} y1={y(goal)} y2={y(goal)} className="pb-goal" />
        <text x={W - P.r} y={y(goal) - 6} textAnchor="end" className="pb-axis pb-goal-t">meta</text>
      </>}
    </svg>
  );
}

/** Resposta em reais: formata como moeda já na digitação. */
function PbMoney({ id, value, onChange }: { id: string; value: number; onChange: (v: number) => void }) {
  const money = useMoneyInput({ value, onChange: (v) => onChange(v ?? 0), min: 0, step: 100 });
  return <input id={id} {...money} />;
}
