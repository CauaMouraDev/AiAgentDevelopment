/**
 * Índice Fix your pocket: diagnóstico do bolso de uma pessoa, família ou empresa (0 a 100),
 * com pilares explicáveis e um plano de conserto priorizado, em que cada ação mostra o índice projetado.
 * Conteúdo educacional: não é recomendação de produto financeiro.
 */

export type Mode = "pessoal" | "familia" | "empresa";
export type Item = { id: string; label: string; amount: number; member?: string };
export type Expense = Item & { category: string; essential: boolean; fixed: boolean };
export type Debt = { id: string; label: string; balance: number; rate: number; payment: number }; // rate: % ao mês
export type Goal = { id: string; label: string; target: number; saved: number; months: number };
export type Member = { id: string; name: string; role: "adulto" | "jovem" | "dependente" };
export type Business = {
  revenue: number; variablePct: number; taxPct: number; proLabore: number; cash: number;
  receivableDays: number; payableDays: number; mixesAccounts: boolean;
};
export type WorkspaceData = {
  incomes: Item[]; expenses: Expense[]; debts: Debt[]; goals: Goal[]; reserve: number;
  members: Member[]; business: Business;
};

export const CATEGORIES = [
  "Moradia", "Contas da casa", "Alimentação", "Transporte", "Saúde", "Educação", "Assinaturas", "Delivery e restaurantes",
  "Lazer", "Compras", "Tarifas e juros", "Filhos", "Pets", "Outros",
] as const;
export const BUSINESS_CATEGORIES = ["Aluguel e estrutura", "Folha e encargos", "Sistemas e assinaturas", "Marketing", "Contador e taxas", "Tarifas e juros", "Outros"] as const;
/** Categorias onde costumam estar os "vazamentos" do bolso */
const LEAKS = new Set(["Assinaturas", "Delivery e restaurantes", "Tarifas e juros", "Sistemas e assinaturas"]);

export const uid = () => Math.random().toString(36).slice(2, 10);

export function emptyData(mode: Mode): WorkspaceData {
  const base: WorkspaceData = {
    incomes: [], expenses: [], debts: [], goals: [], reserve: 0, members: [],
    business: { revenue: 0, variablePct: 35, taxPct: 6, proLabore: 0, cash: 0, receivableDays: 30, payableDays: 30, mixesAccounts: false },
  };
  if (mode === "empresa") {
    base.business = { revenue: 45000, variablePct: 35, taxPct: 6, proLabore: 6000, cash: 25000, receivableDays: 35, payableDays: 20, mixesAccounts: true };
    base.expenses = [
      { id: uid(), label: "Aluguel", amount: 4500, category: "Aluguel e estrutura", essential: true, fixed: true },
      { id: uid(), label: "Salários e encargos", amount: 9800, category: "Folha e encargos", essential: true, fixed: true },
      { id: uid(), label: "Sistemas", amount: 650, category: "Sistemas e assinaturas", essential: false, fixed: true },
      { id: uid(), label: "Contabilidade", amount: 900, category: "Contador e taxas", essential: true, fixed: true },
    ];
    base.debts = [{ id: uid(), label: "Capital de giro", balance: 30000, rate: 3.2, payment: 2100 }];
    return base;
  }
  base.incomes = [{ id: uid(), label: mode === "familia" ? "Salário (adulto 1)" : "Salário", amount: mode === "familia" ? 6500 : 5200 }];
  if (mode === "familia") {
    base.incomes.push({ id: uid(), label: "Salário (adulto 2)", amount: 4300 });
    base.members = [
      { id: uid(), name: "Adulto 1", role: "adulto" }, { id: uid(), name: "Adulto 2", role: "adulto" }, { id: uid(), name: "Filho(a)", role: "dependente" },
    ];
  }
  const k = mode === "familia" ? 1.9 : 1;
  base.expenses = [
    { id: uid(), label: "Aluguel ou financiamento", amount: Math.round(1600 * k), category: "Moradia", essential: true, fixed: true },
    { id: uid(), label: "Mercado", amount: Math.round(900 * k), category: "Alimentação", essential: true, fixed: false },
    { id: uid(), label: "Luz, água, internet", amount: Math.round(380 * k), category: "Contas da casa", essential: true, fixed: true },
    { id: uid(), label: "Transporte", amount: Math.round(450 * k), category: "Transporte", essential: true, fixed: false },
    { id: uid(), label: "Streaming e apps", amount: Math.round(120 * k), category: "Assinaturas", essential: false, fixed: true },
    { id: uid(), label: "Delivery", amount: Math.round(380 * k), category: "Delivery e restaurantes", essential: false, fixed: false },
  ];
  if (mode === "familia") base.expenses.push({ id: uid(), label: "Escola", amount: 1400, category: "Educação", essential: true, fixed: true });
  base.debts = [{ id: uid(), label: "Cartão de crédito (rotativo)", balance: 3800, rate: 12, payment: 520 }];
  base.goals = [{ id: uid(), label: "Reserva de emergência", target: 0, saved: 0, months: 12 }];
  return base;
}

const sum = (xs: number[]) => xs.reduce((s, x) => s + (Number.isFinite(x) ? x : 0), 0);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** 0 no pior valor, 1 no melhor, linear entre eles (funciona com escalas invertidas) */
const scale = (v: number, worst: number, best: number) => clamp((v - worst) / (best - worst), 0, 1);

export type Pillar = { id: string; label: string; score: number; max: number; value: string; hint: string };
export type Action = {
  id: string; title: string; detail: string; impact: string;
  /** Estado projetado depois do passo (usado na simulação do índice). */
  apply: (d: WorkspaceData) => WorkspaceData;
  /**
   * O que muda nos números da pessoa ao clicar em "Aplicar". `null` = passo que leva meses (juntar reserva ou caixa):
   * só entra na simulação, para não registrar dinheiro que ainda não existe. Sem o campo, vale `apply`.
   */
  commit?: ((d: WorkspaceData) => WorkspaceData) | null;
  gain?: number;
};

export type Diagnosis = {
  score: number; grade: "crítico" | "atenção" | "estável" | "saudável" | "blindado";
  pillars: Pillar[]; actions: Action[];
  totals: Record<string, number>;
  split?: { needs: number; wants: number; future: number }; // 50/30/20
  byCategory: Array<{ category: string; amount: number }>;
  leaks: Array<{ label: string; monthly: number; yearly: number }>;
};

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct = (v: number) => `${(v * 100).toFixed(0)}%`;

export function grade(score: number): Diagnosis["grade"] {
  return score < 35 ? "crítico" : score < 55 ? "atenção" : score < 70 ? "estável" : score < 85 ? "saudável" : "blindado";
}

/** Meses para quitar uma dívida com parcela fixa (Infinity se a parcela não cobre os juros). */
export function payoffMonths(balance: number, ratePct: number, payment: number) {
  const i = ratePct / 100;
  if (balance <= 0) return 0;
  if (payment <= balance * i) return Infinity;
  if (i === 0) return Math.ceil(balance / payment);
  return Math.ceil(-Math.log(1 - (balance * i) / payment) / Math.log(1 + i));
}

export function diagnose(mode: Mode, d: WorkspaceData, withActions = true): Diagnosis {
  return mode === "empresa" ? diagnoseBusiness(d, withActions) : diagnoseHousehold(mode, d, withActions);
}

function categories(d: WorkspaceData) {
  const m = new Map<string, number>();
  for (const e of d.expenses) m.set(e.category, (m.get(e.category) ?? 0) + (e.amount || 0));
  return [...m].map(([category, amount]) => ({ category, amount })).filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount);
}
function leaksOf(d: WorkspaceData) {
  return d.expenses.filter((e) => LEAKS.has(e.category) && e.amount > 0).map((e) => ({ label: e.label, monthly: e.amount, yearly: e.amount * 12 }))
    .sort((a, b) => b.monthly - a.monthly);
}

function diagnoseHousehold(mode: Mode, d: WorkspaceData, withActions: boolean): Diagnosis {
  const income = sum(d.incomes.map((i) => i.amount));
  const expenses = sum(d.expenses.map((e) => e.amount));
  const essential = sum(d.expenses.filter((e) => e.essential).map((e) => e.amount));
  const fixed = sum(d.expenses.filter((e) => e.fixed).map((e) => e.amount));
  const debtPay = sum(d.debts.map((x) => x.payment));
  const debtBal = sum(d.debts.map((x) => x.balance));
  const leftover = income - expenses - debtPay;
  const savingsRate = income > 0 ? leftover / income : -1;
  const dependents = d.members.filter((m) => m.role !== "adulto").length;
  const reserveTargetMonths = 6 + (mode === "familia" ? Math.min(6, dependents) : 0);
  const reserveTarget = (essential + debtPay) * reserveTargetMonths;
  const reserveMonths = essential + debtPay > 0 ? d.reserve / (essential + debtPay) : 0;
  const dti = debtPay <= 0 ? 0 : income > 0 ? debtPay / income : 1;
  const expensive = d.debts.filter((x) => x.rate >= 4 && x.balance > 0);
  const fixedRatio = fixed <= 0 ? 0 : income > 0 ? fixed / income : 1;
  const goalsOk = d.goals.filter((g) => g.target > 0 && g.months > 0);
  const goalNeed = sum(goalsOk.map((g) => Math.max(0, g.target - g.saved) / g.months));
  const goalFeasible = goalsOk.length > 0 && leftover > 0 ? clamp(leftover / Math.max(1, goalNeed), 0, 1) : 0;

  const pillars: Pillar[] = [
    { id: "sobra", label: "Sobra do mês", max: 25, score: 25 * scale(savingsRate, 0, 0.2), value: pct(Math.max(-1, savingsRate)),
      hint: savingsRate < 0 ? "Gasta mais do que ganha" : "Meta: sobrar 20% da renda" },
    { id: "reserva", label: "Reserva de emergência", max: 25, score: 25 * scale(reserveMonths, 0, reserveTargetMonths),
      value: `${reserveMonths.toFixed(1).replace(".", ",")} de ${reserveTargetMonths} meses`, hint: "Meses de gastos essenciais guardados" },
    { id: "dividas", label: "Peso das dívidas", max: 25, score: 25 * scale(dti, 0.35, 0.1) * (expensive.length ? 0.6 : 1), value: pct(dti),
      hint: expensive.length ? `${expensive.length} dívida(s) com juros altos` : "Parcelas sobre a renda (ideal até 10%)" },
    { id: "fixos", label: "Custos fixos", max: 15, score: 15 * scale(fixedRatio, 0.8, 0.5), value: pct(fixedRatio), hint: "Fixos sobre a renda (ideal até 50%)" },
    { id: "metas", label: "Metas com plano", max: 10, score: 10 * goalFeasible, value: goalsOk.length ? `${goalsOk.length} meta(s)` : "nenhuma",
      hint: goalsOk.length ? `Precisa guardar ${brl(goalNeed)}/mês` : "Defina valor e prazo" },
  ];
  const score = Math.round(sum(pillars.map((p) => p.score)));
  const wants = expenses - essential;
  const split = income > 0 ? { needs: (essential + debtPay) / income, wants: wants / income, future: Math.max(0, leftover) / income } : undefined;

  const actions: Action[] = [];
  if (withActions) {
    // 1. Dívida cara primeiro (método avalanche)
    const worst = [...expensive].sort((a, b) => b.rate - a.rate)[0];
    if (worst) {
      const newRate = 2.5, oldInt = worst.balance * (worst.rate / 100), newInt = worst.balance * (newRate / 100);
      actions.push({
        id: "debt", title: `Troque a dívida "${worst.label}" por uma mais barata`,
        detail: `Ela cobra ${worst.rate.toFixed(1).replace(".", ",")}% ao mês. Renegociar ou fazer a portabilidade para algo perto de ${newRate}% ao mês corta cerca de ${brl(oldInt - newInt)} de juros já no primeiro mês. Quite as dívidas da mais cara para a mais barata.${/cart[aã]o|rotativ/i.test(worst.label) ? " No cartão, o rotativo só pode durar até a fatura seguinte; depois o banco precisa oferecer parcelamento com juros menores, e juros e encargos somados não podem passar do valor original da dívida (Lei 14.690/2023)." : ""}`,
        impact: `−${brl(oldInt - newInt)}/mês em juros`,
        apply: (x) => ({ ...x, debts: x.debts.map((y) => (y.id === worst.id ? { ...y, rate: newRate } : y)) }),
      });
    }
    // 2. Vazamentos
    const lk = leaksOf(d), lkTotal = sum(lk.map((l) => l.monthly));
    if (lkTotal > 0) {
      actions.push({
        id: "leaks", title: "Feche os vazamentos do bolso",
        detail: `Assinaturas, delivery e tarifas somam ${brl(lkTotal)} por mês (${brl(lkTotal * 12)} por ano). Cortar metade libera ${brl(lkTotal / 2)} por mês sem mexer no essencial.`,
        impact: `+${brl(lkTotal / 2)}/mês`,
        apply: (x) => ({ ...x, expenses: x.expenses.map((e) => (LEAKS.has(e.category) ? { ...e, amount: Math.round(e.amount / 2) } : e)) }),
      });
    }
    // 3. Gastos não essenciais
    if (wants > 0 && (savingsRate < 0.2)) {
      const cut = Math.round(wants * 0.15);
      actions.push({
        id: "wants", title: "Reduza 15% dos gastos não essenciais",
        detail: `Você gasta ${brl(wants)} por mês com o que não é essencial. Um corte de 15% (${brl(cut)}) vai direto para a reserva e as metas.`,
        impact: `+${brl(cut)}/mês`,
        apply: (x) => ({ ...x, expenses: x.expenses.map((e) => (e.essential ? e : { ...e, amount: Math.round(e.amount * 0.85) })) }),
      });
    }
    // 4. Reserva
    if (d.reserve < reserveTarget && leftover > 0) {
      const monthly = Math.max(50, Math.round(leftover * 0.5));
      const months = Math.ceil((reserveTarget - d.reserve) / monthly);
      actions.push({
        id: "reserve", title: "Automatize a reserva de emergência",
        detail: `Programe ${brl(monthly)} por mês, no dia do pagamento, para uma aplicação de liquidez diária. Em ${months} meses você chega a ${brl(reserveTarget)} (${reserveTargetMonths} meses de gastos essenciais${mode === "familia" && dependents ? `, com 1 mês extra por dependente` : ""}).`,
        impact: `reserva completa em ${months} meses`,
        apply: (x) => ({ ...x, reserve: Math.min(reserveTarget, x.reserve + monthly * 12) }),
        commit: null,
      });
    }
    // 5. Fixos
    if (fixedRatio > 0.6) {
      const top = categories(d).find((c) => d.expenses.some((e) => e.category === c.category && e.fixed));
      if (top) actions.push({
        id: "fixed", title: `Renegocie o maior custo fixo: ${top.category}`,
        detail: `Custos fixos levam ${pct(fixedRatio)} da renda. Renegociar planos, contratos e tarifas desse grupo em 10% libera ${brl(top.amount * 0.1)} por mês, todos os meses.`,
        impact: `+${brl(top.amount * 0.1)}/mês`,
        apply: (x) => ({ ...x, expenses: x.expenses.map((e) => (e.category === top.category && e.fixed ? { ...e, amount: Math.round(e.amount * 0.9) } : e)) }),
      });
    }
    if (!goalsOk.length) actions.push({
      id: "goal", title: "Dê nome, valor e prazo para um objetivo",
      detail: "Quem escreve a meta com valor e data guarda com mais constância. Comece pela reserva de emergência.",
      impact: "+ pontos em Metas",
      apply: (x) => ({ ...x, goals: [...x.goals, { id: "g-plan", label: "Reserva de emergência", target: Math.round(reserveTarget), saved: x.reserve, months: 24 }] }),
    });
    for (const a of actions) a.gain = diagnose(mode, a.apply(d), false).score - score;
    actions.sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0));
  }
  return {
    score, grade: grade(score), pillars, actions, split, byCategory: categories(d), leaks: leaksOf(d),
    totals: { income, expenses, essential, fixed, debtPay, debtBal, leftover, reserveTarget, reserveMonths, savingsRate,
      perCapita: mode === "familia" && d.members.length ? income / d.members.length : NaN },
  };
}

function diagnoseBusiness(d: WorkspaceData, withActions: boolean): Diagnosis {
  const b = d.business;
  const fixed = sum(d.expenses.map((e) => e.amount));
  const debtPay = sum(d.debts.map((x) => x.payment));
  const cm = 1 - b.variablePct / 100 - b.taxPct / 100; // margem de contribuição
  const structure = fixed + b.proLabore + debtPay;
  const breakeven = cm > 0 ? structure / cm : Infinity;
  const profit = b.revenue * cm - structure;
  const margin = b.revenue > 0 ? profit / b.revenue : -1;
  const runway = structure > 0 ? b.cash / structure : 0;
  const cycle = b.receivableDays - b.payableDays;
  const safety = b.revenue > 0 && Number.isFinite(breakeven) ? (b.revenue - breakeven) / b.revenue : -1;
  const expensive = d.debts.filter((x) => x.rate >= 3 && x.balance > 0);

  const pillars: Pillar[] = [
    { id: "margem", label: "Margem de lucro", max: 25, score: 25 * scale(margin, 0, 0.15), value: pct(margin), hint: "Lucro sobre o faturamento (meta: 15%)" },
    { id: "equilibrio", label: "Folga sobre o ponto de equilíbrio", max: 20, score: 20 * scale(safety, 0, 0.3),
      value: Number.isFinite(breakeven) ? brl(breakeven) : "margem negativa", hint: `Faturamento mínimo para não ter prejuízo · folga ${pct(Math.max(-1, safety))}` },
    { id: "caixa", label: "Caixa de giro", max: 25, score: 25 * scale(runway, 0, 3), value: `${runway.toFixed(1).replace(".", ",")} meses`, hint: "Meses de custos cobertos (meta: 3)" },
    { id: "ciclo", label: "Ciclo financeiro", max: 15, score: 15 * scale(cycle, 45, 0), value: `${cycle} dias`, hint: "Dias entre pagar fornecedores e receber dos clientes" },
    { id: "separacao", label: "Separação PF × PJ", max: 15, score: b.mixesAccounts ? 0 : 15 * (expensive.length ? 0.6 : 1),
      value: b.mixesAccounts ? "contas misturadas" : "separadas", hint: b.mixesAccounts ? "Pessoal e empresa no mesmo bolso" : expensive.length ? "Dívida cara pesa no caixa" : "Pró-labore definido" },
  ];
  const score = Math.round(sum(pillars.map((p) => p.score)));
  const actions: Action[] = [];
  if (withActions) {
    if (b.mixesAccounts) actions.push({
      id: "sep", title: "Separe as contas e defina um pró-labore fixo",
      detail: "Conta da empresa só para a empresa e um valor fixo por mês para você. Sem isso, não dá para saber se o negócio dá lucro.",
      impact: "PF e PJ separadas", apply: (x) => ({ ...x, business: { ...x.business, mixesAccounts: false } }),
    });
    if (cycle > 0) {
      // Receber antes libera de uma vez as vendas que estariam a receber nesses dias
      const days = Math.min(15, cycle, b.receivableDays), freed = (b.revenue / 30) * days;
      if (days > 0) actions.push({
        id: "cycle", title: "Encurte o ciclo financeiro",
        detail: `Você recebe ${cycle} dias depois de pagar. Receber ${days} dias antes (Pix ou boleto à vista com pequeno desconto, menos vendas a prazo) libera cerca de ${brl(freed)} de caixa uma única vez. Alongar o prazo com fornecedores ajuda no mesmo sentido.`,
        impact: `+${brl(freed)} de caixa`,
        apply: (x) => ({ ...x, business: { ...x.business, receivableDays: Math.max(0, x.business.receivableDays - days), cash: x.business.cash + freed } }),
        commit: (x) => ({ ...x, business: { ...x.business, receivableDays: Math.max(0, x.business.receivableDays - days) } }),
      });
    }
    if (b.variablePct > 0) actions.push({
      id: "price", title: "Revise preço ou custo variável em 3 pontos",
      detail: `Cada 3 pontos de margem de contribuição valem ${brl(b.revenue * 0.03)} por mês. Reajuste preços dos itens com menor margem ou renegocie insumos.`,
      impact: `+${brl(b.revenue * 0.03)}/mês`,
      apply: (x) => ({ ...x, business: { ...x.business, variablePct: Math.max(0, x.business.variablePct - 3) } }),
    });
    const worst = [...expensive].sort((a, c) => c.rate - a.rate)[0];
    if (worst) actions.push({
      id: "debt", title: `Troque a dívida "${worst.label}" por uma linha mais barata`,
      detail: `Ela custa ${worst.rate.toFixed(1).replace(".", ",")}% ao mês. Linhas para empresas com garantia ou programas públicos de crédito costumam cobrar menos; comparar o CET pode cortar ${brl(worst.balance * (worst.rate - 1.8) / 100)} de juros por mês.`,
      impact: `−${brl(worst.balance * (worst.rate - 1.8) / 100)}/mês`,
      apply: (x) => ({ ...x, debts: x.debts.map((y) => (y.id === worst.id ? { ...y, rate: 1.8, payment: Math.max(y.balance * 0.03, y.payment * 0.8) } : y)) }),
    });
    if (runway < 3 && profit > 0) actions.push({
      id: "cash", title: "Monte uma reserva de capital de giro",
      detail: `Guarde ${brl(profit * 0.4)} por mês (40% do lucro) até ter 3 meses de custos (${brl(structure * 3)}) em aplicação de liquidez diária.`,
      impact: `3 meses de caixa em ${Math.ceil(Math.max(0, structure * 3 - b.cash) / Math.max(1, profit * 0.4))} meses`,
      apply: (x) => ({ ...x, business: { ...x.business, cash: Math.max(x.business.cash, structure * 3) } }),
      commit: null,
    });
    const lk = leaksOf(d), lkTotal = sum(lk.map((l) => l.monthly));
    if (lkTotal > 0) actions.push({
      id: "leaks", title: "Audite sistemas, assinaturas e tarifas",
      detail: `Somam ${brl(lkTotal)} por mês. Cancele licenças sem uso e negocie pacotes de tarifas: cortar 30% rende ${brl(lkTotal * 0.3)} por mês.`,
      impact: `+${brl(lkTotal * 0.3)}/mês`,
      apply: (x) => ({ ...x, expenses: x.expenses.map((e) => (LEAKS.has(e.category) ? { ...e, amount: Math.round(e.amount * 0.7) } : e)) }),
    });
    for (const a of actions) a.gain = diagnose("empresa", a.apply(d), false).score - score;
    actions.sort((a, c) => (c.gain ?? 0) - (a.gain ?? 0));
  }
  return {
    score, grade: grade(score), pillars, actions, byCategory: categories(d), leaks: leaksOf(d),
    totals: { revenue: b.revenue, fixed, debtPay, cm, breakeven, profit, margin, runway, cycle, structure },
  };
}

/** Aplica várias ações em sequência (o "e se eu fizer tudo isso?") */
export function applyAll(d: WorkspaceData, actions: Action[]) {
  return actions.reduce((acc, a) => a.apply(acc), d);
}

/** Validação leve do JSON salvo (vindo do navegador ou do banco). */
export function cleanData(mode: Mode, raw: unknown): WorkspaceData {
  const base = emptyData(mode);
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<WorkspaceData>;
  const n = (v: unknown, max = 1e10) => (Number.isFinite(Number(v)) ? clamp(Number(v), 0, max) : 0);
  const s = (v: unknown, max = 60) => String(v ?? "").slice(0, max);
  const arr = <T,>(v: unknown, f: (x: Record<string, unknown>) => T, max = 60): T[] => (Array.isArray(v) ? v.slice(0, max).map((x) => f((x ?? {}) as Record<string, unknown>)) : []);
  return {
    incomes: arr(r.incomes, (x) => ({ id: s(x.id, 12) || uid(), label: s(x.label), amount: n(x.amount) })),
    expenses: arr(r.expenses, (x) => ({ id: s(x.id, 12) || uid(), label: s(x.label), amount: n(x.amount), category: s(x.category, 40) || "Outros", essential: Boolean(x.essential), fixed: Boolean(x.fixed) }), 120),
    debts: arr(r.debts, (x) => ({ id: s(x.id, 12) || uid(), label: s(x.label), balance: n(x.balance), rate: n(x.rate, 100), payment: n(x.payment) })),
    goals: arr(r.goals, (x) => ({ id: s(x.id, 12) || uid(), label: s(x.label), target: n(x.target), saved: n(x.saved), months: Math.round(n(x.months, 600)) })),
    members: arr(r.members, (x) => ({ id: s(x.id, 12) || uid(), name: s(x.name, 40), role: (["adulto", "jovem", "dependente"].includes(String(x.role)) ? x.role : "adulto") as Member["role"] }), 20),
    reserve: n(r.reserve),
    business: r.business && typeof r.business === "object" ? {
      revenue: n(r.business.revenue), variablePct: n(r.business.variablePct, 100), taxPct: n(r.business.taxPct, 100), proLabore: n(r.business.proLabore),
      cash: n(r.business.cash), receivableDays: Math.round(n(r.business.receivableDays, 365)), payableDays: Math.round(n(r.business.payableDays, 365)),
      mixesAccounts: Boolean(r.business.mixesAccounts),
    } : base.business,
  };
}
