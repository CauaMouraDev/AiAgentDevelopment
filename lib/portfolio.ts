/**
 * Estudo de perfil do investidor e carteira de referência detalhada (conteúdo educacional).
 * O perfil combina CAPACIDADE de correr risco (prazo, idade, estabilidade da renda, dependentes, reserva, dívidas)
 * com a TOLERÂNCIA declarada (reação a quedas, perda máxima aceita, cenário preferido, experiência).
 * A capacidade limita a tolerância: quem precisa do dinheiro logo não deve ter carteira arrojada, mesmo que goste de risco.
 * Retornos e volatilidades são PREMISSAS hipotéticas de longo prazo, não promessa de rentabilidade.
 */

export type Answers = {
  idade: number; // 0 <25 · 1 25-34 · 2 35-49 · 3 50-64 · 4 65+
  renda: number; // renda mensal líquida (R$)
  gastos: number; // gastos mensais (R$)
  reserva: number; // reserva de emergência já guardada (R$)
  estabilidade: number; // 0 instável/autônomo · 1 variável/empresário · 2 CLT · 3 servidor/aposentado
  dependentes: number; // 0 nenhum · 1 um · 2 dois ou mais
  dividas: number; // 0 nenhuma · 1 financiamento em dia · 2 dívida cara (cartão, cheque especial, empréstimo pessoal)
  objetivo: number; // 0 reserva/segurança · 1 comprar um bem · 2 renda passiva · 3 aposentadoria · 4 crescimento
  prazo: number; // anos
  inicial: number; // valor para investir agora (R$)
  aporte: number; // aporte mensal (R$)
  meta: number; // valor desejado ao fim do prazo (R$, 0 = sem meta)
  resgates: number; // 0 não preciso mexer · 1 talvez parte antes · 2 preciso de liquidez frequente
  queda: number; // 0 vende tudo · 1 vende parte · 2 espera · 3 aporta mais
  perdaMax: number; // 0 nenhuma · 1 até 5% · 2 até 10% · 3 até 20% · 4 mais de 20%
  cenario: number; // 0 seguro · 1 equilibrado · 2 agressivo
  experiencias?: number; // bits das classes que já investiu (ver EXPERIENCE_OPTIONS); define "experiencia"
  experiencia: number; // 0 só poupança · 1 renda fixa · 2 ações/FIIs · 3 vários anos, inclusive exterior/cripto
  conhecimento: number; // 0 iniciante · 1 intermediário · 2 avançado
  exterior: boolean;
  cripto: boolean;
  rendaMensal: boolean; // prefere renda recorrente (FIIs, dividendos)
  isencao: boolean; // prioriza investimentos isentos de IR
};

/** Opções de "Em que você já investiu?" (múltipla escolha): [rótulo, nível de experiência que a opção indica] */
export const EXPERIENCE_OPTIONS: Array<[string, number]> = [
  ["Poupança", 0], ["Renda fixa (CDB, Tesouro)", 1], ["Fundos ou previdência", 1], ["Ações", 2], ["FIIs", 2], ["Exterior", 3], ["Cripto", 3],
];
/** Nível de experiência a partir das opções marcadas: o maior nível marcado (exterior/cripto só contam 3 com renda variável). */
export function experienceLevel(mask: number) {
  const lv = EXPERIENCE_OPTIONS.filter((_, i) => mask & (1 << i)).map(([, l]) => l);
  if (!lv.length) return 0;
  const max = Math.max(...lv);
  return max === 3 && !(mask & ((1 << 3) | (1 << 4))) ? 2 : max;
}

export const PROFILES = [
  { id: "conservador", label: "Conservador" },
  { id: "cons-mod", label: "Conservador-moderado" },
  { id: "moderado", label: "Moderado" },
  { id: "mod-arr", label: "Moderado-arrojado" },
  { id: "arrojado", label: "Arrojado" },
] as const;
export type ProfileId = (typeof PROFILES)[number]["id"];

export type ClassKey = "pos" | "rf" | "acoes" | "fiis" | "intl" | "cripto";
export const CLASSES: Array<{ key: ClassKey; label: string; color: string }> = [
  { key: "pos", label: "Liquidez / pós-fixado", color: "var(--viz-1)" },
  { key: "rf", label: "Renda fixa inflação e prefixada", color: "var(--viz-2)" },
  { key: "acoes", label: "Ações Brasil", color: "var(--viz-3)" },
  { key: "fiis", label: "Fundos imobiliários", color: "var(--viz-4)" },
  { key: "intl", label: "Internacional", color: "var(--viz-5)" },
  { key: "cripto", label: "Cripto", color: "var(--viz-6)" },
];

/** Alocação-modelo por perfil, em %: pos, rf, ações, FIIs, internacional, cripto. */
const MODELS: Record<ProfileId, number[]> = {
  conservador: [45, 40, 5, 5, 5, 0],
  "cons-mod": [30, 40, 12, 9, 9, 0],
  moderado: [20, 35, 20, 12, 11, 2],
  "mod-arr": [12, 28, 27, 14, 15, 4],
  arrojado: [8, 20, 33, 14, 19, 6],
};

export type Sub = {
  id: string; cls: ClassKey; name: string; examples: string;
  risk: 1 | 2 | 3 | 4 | 5; liquidity: string; tax: string; exempt: boolean; income: number; // rendimento distribuído estimado a.a. (0-1)
  why: string;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

export function capacityScore(a: Answers) {
  let s = 0;
  s += [22, 20, 16, 10, 5][a.idade] ?? 12; // máx 22
  s += a.prazo >= 10 ? 26 : a.prazo >= 5 ? 18 : a.prazo >= 2 ? 9 : 0; // máx 26
  s += [4, 9, 12, 14][a.estabilidade] ?? 8; // máx 14
  s += [10, 6, 2][a.dependentes] ?? 4; // máx 10
  s += [10, 6, 0][a.dividas] ?? 5; // máx 10
  s += [12, 6, 0][a.resgates] ?? 6; // máx 12
  const target = reserveTarget(a);
  s += a.reserva >= target ? 6 : a.reserva >= target / 2 ? 3 : 0; // máx 6
  return clamp(s, 0, 100);
}

export function toleranceScore(a: Answers) {
  let s = 0;
  s += [0, 8, 20, 28][a.queda] ?? 10; // máx 28
  s += [0, 6, 12, 20, 26][a.perdaMax] ?? 10; // máx 26
  s += [2, 12, 22][a.cenario] ?? 10; // máx 22
  s += [0, 6, 12, 16][a.experiencia] ?? 6; // máx 16
  s += [0, 4, 8][a.conhecimento] ?? 4; // máx 8
  return clamp(s, 0, 100);
}

/** A capacidade limita a tolerância: perfil final nunca passa muito da capacidade. */
export function finalScore(a: Answers) {
  const cap = capacityScore(a), tol = toleranceScore(a);
  return Math.round(Math.min((cap + tol) / 2, cap + 10, tol + 15));
}

export function profileOf(score: number): ProfileId {
  return score < 25 ? "conservador" : score < 42 ? "cons-mod" : score < 60 ? "moderado" : score < 76 ? "mod-arr" : "arrojado";
}

/** Reserva ideal: 6 meses de gastos com renda estável, 12 com renda variável; +1 mês por dependente. */
export function reserveTarget(a: Answers) {
  const months = (a.estabilidade >= 2 ? 6 : 12) + a.dependentes;
  return a.gastos * months;
}

export type Built = {
  profile: ProfileId;
  score: number; capacity: number; tolerance: number;
  weights: Record<ClassKey, number>;
  subs: Array<Sub & { pct: number }>;
  rules: string[];
  reserve: { target: number; current: number; gap: number; fromInitial: number; monthsToFill: number | null };
  investable: number; // valor do aporte inicial que vai para a carteira (após completar a reserva)
};

export function buildPortfolio(a: Answers): Built {
  const capacity = capacityScore(a), tolerance = toleranceScore(a), score = finalScore(a);
  const profile = profileOf(score);
  const w = [...MODELS[profile]];
  const rules: string[] = [];
  const idx = (k: ClassKey) => CLASSES.findIndex((c) => c.key === k);
  const move = (from: ClassKey, to: Array<[ClassKey, number]>) => {
    const v = w[idx(from)];
    w[idx(from)] = 0;
    to.forEach(([k, share]) => (w[idx(k)] += v * share));
  };

  if (!a.cripto && w[idx("cripto")] > 0) { move("cripto", [["acoes", 0.5], ["intl", 0.5]]); rules.push("Sem cripto, por sua escolha: a fatia foi para ações e internacional."); }
  if (!a.exterior && w[idx("intl")] > 0) { move("intl", [["acoes", 0.5], ["rf", 0.5]]); rules.push("Sem exterior, por sua escolha: a fatia foi dividida entre ações e renda fixa."); }
  if (a.rendaMensal) {
    const take = Math.min(4, w[idx("intl")] + w[idx("acoes")] * 0.2);
    const fromIntl = Math.min(take, w[idx("intl")]);
    w[idx("intl")] -= fromIntl; w[idx("acoes")] -= take - fromIntl; w[idx("fiis")] += take;
    if (take > 0) rules.push("Preferência por renda mensal: mais peso em FIIs e em ações pagadoras de dividendos.");
  }

  // Prazo curto: limite de renda variável (não dá tempo de recuperar uma queda)
  const risky: ClassKey[] = ["acoes", "fiis", "intl", "cripto"];
  const riskyCap = a.prazo < 2 ? 0 : a.prazo < 5 ? 25 : a.resgates === 2 ? 30 : 100;
  const riskySum = risky.reduce((s, k) => s + w[idx(k)], 0);
  if (riskySum > riskyCap) {
    const k = riskyCap / riskySum;
    risky.forEach((c) => (w[idx(c)] *= k));
    const freed = riskySum - riskyCap;
    w[idx("pos")] += freed * (a.prazo < 2 || a.resgates === 2 ? 0.6 : 0.35);
    w[idx("rf")] += freed * (a.prazo < 2 || a.resgates === 2 ? 0.4 : 0.65);
    rules.push(a.prazo < 2 ? "Prazo menor que 2 anos: carteira só em renda fixa, porque a renda variável pode estar em queda quando você precisar do dinheiro."
      : a.prazo < 5 ? "Prazo de 2 a 5 anos: renda variável limitada a 25% da carteira."
      : "Você precisa de liquidez frequente: renda variável limitada a 30% e mais peso em liquidez diária.");
  }
  if (a.dividas === 2) rules.push("Você tem dívida cara: quitar o cartão, o cheque especial ou o empréstimo pessoal rende mais do que qualquer investimento desta lista.");

  // Normaliza para 100 com uma casa decimal
  const total = w.reduce((s, v) => s + v, 0);
  const pct = w.map((v) => round1((v / total) * 100));
  pct[0] = round1(pct[0] + (100 - pct.reduce((s, v) => s + v, 0)));
  // O arredondamento por classe não pode furar o limite de renda variável prometido (ex.: 25,1% num teto de 25%)
  const riskyIdx = risky.map(idx);
  const over = round1(riskyIdx.reduce((s, i) => s + pct[i], 0) - riskyCap);
  if (riskyCap < 100 && over > 0) {
    const big = riskyIdx.reduce((m, i) => (pct[i] > pct[m] ? i : m), riskyIdx[0]);
    pct[big] = round1(pct[big] - over); pct[0] = round1(pct[0] + over);
  }
  const weights = Object.fromEntries(CLASSES.map((c, i) => [c.key, pct[i]])) as Record<ClassKey, number>;

  const subs = splitClasses(weights, a, profile);

  const target = reserveTarget(a);
  const gap = Math.max(0, target - a.reserva);
  const fromInitial = Math.min(a.inicial, gap);
  const leftGap = gap - fromInitial;
  const monthsToFill = leftGap <= 0 ? 0 : a.aporte > 0 ? Math.ceil(leftGap / a.aporte) : null;
  if (gap > 0) rules.push("A reserva de emergência vem antes da carteira: parte do valor inicial completa a reserva em liquidez diária.");

  return { profile, score, capacity, tolerance, weights, subs, rules, reserve: { target, current: a.reserva, gap, fromInitial, monthsToFill }, investable: a.inicial - fromInitial };
}

/** Divide cada classe em subclasses (tipos de produto), conforme perfil e preferências. */
function splitClasses(w: Record<ClassKey, number>, a: Answers, p: ProfileId): Array<Sub & { pct: number }> {
  const bold = p === "mod-arr" || p === "arrojado";
  const cautious = p === "conservador" || p === "cons-mod";
  const exp = a.experiencia >= 2;
  const lci = a.isencao ? 0.35 : 0.2;
  const deb = cautious || !exp ? 0 : 0.12;
  const pre = 0.2;
  const ipca = 1 - lci - deb - pre;
  const small = bold && exp ? 0.2 : 0;
  const divd = a.rendaMensal ? 0.4 : 0.3;
  const etf = 1 - small - divd;
  const parts: Array<[Sub, number]> = [
    [{ id: "selic", cls: "pos", name: "Tesouro Selic", examples: "Tesouro Selic com vencimento mais curto", risk: 1, liquidity: "D+1", tax: "IR regressivo (22,5% a 15%) + IOF até 30 dias", exempt: false, income: 0, why: "Base de liquidez: rende perto da Selic e quase não oscila." }, w.pos * 0.55],
    [{ id: "cdb-dl", cls: "pos", name: "CDB com liquidez diária", examples: "CDB ≥ 100% do CDI, emissor sólido, dentro do limite do FGC", risk: 1, liquidity: "D+0", tax: "IR regressivo", exempt: false, income: 0, why: "Resgate no mesmo dia e garantia do FGC até R$ 250 mil por instituição." }, w.pos * 0.45],
    [{ id: "ipca", cls: "rf", name: "Tesouro IPCA+", examples: `Vencimento próximo do seu prazo (${a.prazo} ${a.prazo === 1 ? "ano" : "anos"})`, risk: 2, liquidity: "D+1 (com marcação a mercado)", tax: "IR regressivo", exempt: false, income: 0, why: "Protege o poder de compra: paga a inflação mais uma taxa real." }, w.rf * ipca],
    [{ id: "pre", cls: "rf", name: "Prefixado", examples: "Tesouro Prefixado ou CDB prefixado", risk: 2, liquidity: "No vencimento (ou D+1 no Tesouro)", tax: "IR regressivo", exempt: false, income: 0, why: "Trava uma taxa hoje; ganha se os juros caírem." }, w.rf * pre],
    [{ id: "lci", cls: "rf", name: "LCI / LCA", examples: "Prazo compatível com o objetivo, dentro do limite do FGC", risk: 1, liquidity: "No vencimento (prazo mínimo de 6 meses; 12 a 36 meses se atreladas ao IPCA)", tax: "Isento de IR para pessoa física se emitido e integralizado até 31/12/2026; emitido ou integralizado a partir de 1º/01/2027 paga 5% (Lei 15.588/2026)", exempt: true, income: 0, why: "IR zero (até 2026) ou de 5% (a partir de 2027): compare pela taxa equivalente de um CDB." }, w.rf * lci],
    [{ id: "deb", cls: "rf", name: "Debêntures incentivadas", examples: "Emissores com bom rating, diversificando entre vários", risk: 3, liquidity: "Baixa (mercado secundário)", tax: "Isento de IR (pessoa física)", exempt: true, income: 0.06, why: "Taxa maior que o Tesouro, isenta, mas sem FGC: exige diversificação." }, w.rf * deb],
    [{ id: "etf-br", cls: "acoes", name: "ETF de Ibovespa", examples: "Ex.: BOVA11, BOVV11", risk: 4, liquidity: "D+2", tax: "15% sobre o lucro na venda", exempt: false, income: 0.03, why: "Diversifica em dezenas de empresas com uma só compra." }, w.acoes * etf],
    [{ id: "div", cls: "acoes", name: "Ações pagadoras de dividendos", examples: "Empresas maduras: bancos, energia, saneamento, seguros", risk: 4, liquidity: "D+2", tax: "Dividendos: retenção de 10% só se a mesma empresa pagar mais de R$ 50 mil no mês a você (Lei 15.270/2025); 15% sobre o ganho na venda", exempt: false, income: 0.07, why: "Gera renda recorrente e costuma oscilar menos que o índice." }, w.acoes * divd],
    [{ id: "small", cls: "acoes", name: "Small caps", examples: "Ex.: SMAL11 ou seleção própria", risk: 5, liquidity: "D+2", tax: "15% sobre o lucro na venda", exempt: false, income: 0.02, why: "Mais potencial de crescimento, com oscilação bem maior." }, w.acoes * small],
    [{ id: "fii-t", cls: "fiis", name: "FIIs de tijolo", examples: "Logística, lajes corporativas, shoppings", risk: 3, liquidity: "D+2", tax: "Rendimentos isentos (regras do FII); 20% sobre o ganho na venda", exempt: true, income: 0.085, why: "Aluguel de imóveis reais, com reajuste pela inflação." }, w.fiis * 0.55],
    [{ id: "fii-p", cls: "fiis", name: "FIIs de papel (CRI)", examples: "Carteiras de CRI pulverizadas e de bom risco", risk: 3, liquidity: "D+2", tax: "Rendimentos isentos para o cotista (regras do FII); o fundo paga 5% sobre CRI emitidos ou integralizados a partir de 2027 (Lei 15.588/2026); 20% sobre o ganho na venda", exempt: true, income: 0.11, why: "Renda mensal atrelada ao CDI ou ao IPCA." }, w.fiis * 0.45],
    [{ id: "sp500", cls: "intl", name: "ETF de S&P 500", examples: "Ex.: IVVB11 (na B3, em reais)", risk: 4, liquidity: "D+2", tax: "15% sobre o lucro na venda", exempt: false, income: 0.01, why: "Exposição às maiores empresas dos EUA e ao dólar." }, w.intl * 0.7],
    [{ id: "global", cls: "intl", name: "ETF global / outros mercados", examples: "ETFs de ações globais ou BDRs de ETFs", risk: 4, liquidity: "D+2", tax: "15% sobre o lucro na venda", exempt: false, income: 0.01, why: "Diversifica além dos EUA e do Brasil." }, w.intl * 0.3],
    [{ id: "btc", cls: "cripto", name: "ETF de Bitcoin", examples: "ETF de Bitcoin listado na B3", risk: 5, liquidity: "D+2", tax: "15% sobre o lucro na venda", exempt: false, income: 0, why: "Ativo descorrelacionado, mas extremamente volátil: peso pequeno." }, w.cripto * 0.8],
    [{ id: "eth", cls: "cripto", name: "ETF de Ethereum", examples: "ETF de Ethereum listado na B3", risk: 5, liquidity: "D+2", tax: "15% sobre o lucro na venda", exempt: false, income: 0, why: "Complementa o Bitcoin dentro do pequeno peso em cripto." }, w.cripto * 0.2],
  ];
  const out = parts.filter(([, v]) => v > 0.05).map(([s, v]) => ({ ...s, pct: round1(v) }));
  const diff = round1(100 - out.reduce((s, x) => s + x.pct, 0));
  if (out.length && diff !== 0) out[0].pct = round1(out[0].pct + diff);
  return out;
}

/** Premissas hipotéticas de retorno nominal e volatilidade anuais por classe. */
export function assumptions(cdi: number, ipca: number) {
  return {
    pos: { ret: cdi, vol: 0.5 },
    rf: { ret: Math.max(cdi - 0.5, ipca + 6), vol: 5 },
    acoes: { ret: cdi + 3, vol: 24 },
    fiis: { ret: cdi + 1, vol: 15 },
    intl: { ret: ipca + 6.5, vol: 18 },
    cripto: { ret: 18, vol: 65 },
  } satisfies Record<ClassKey, { ret: number; vol: number }>;
}

/** Retorno esperado e volatilidade da carteira (correlação média de 0,3 entre as classes de risco). */
export function portfolioStats(weights: Record<ClassKey, number>, cdi: number, ipca: number) {
  const as = assumptions(cdi, ipca);
  const keys = CLASSES.map((c) => c.key);
  const ret = keys.reduce((s, k) => s + (weights[k] / 100) * as[k].ret, 0);
  let varp = 0;
  for (const i of keys) for (const j of keys) {
    const rho = i === j ? 1 : i === "pos" || j === "pos" ? 0 : 0.3;
    varp += (weights[i] / 100) * (weights[j] / 100) * as[i].vol * as[j].vol * rho;
  }
  return { ret, vol: Math.sqrt(varp) };
}

/** Simulação de Monte Carlo (semente fixa): percentis 10, 50 e 90 do patrimônio ano a ano. */
/**
 * `skip`: parte dos primeiros aportes que vai para a reserva de emergência (não entra na carteira).
 */
export function project(initial: number, monthly: number, years: number, retPct: number, volPct: number, goal: number, paths = 600, skip = 0) {
  const months = Math.max(1, Math.round(years * 12));
  const mu = Math.log(1 + retPct / 100) / 12, sig = volPct / 100 / Math.sqrt(12);
  let seed = 42;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const gauss = () => { const u = Math.max(rnd(), 1e-9), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const yearly: number[][] = Array.from({ length: Math.ceil(months / 12) + 1 }, () => []);
  let hits = 0;
  for (let p = 0; p < paths; p++) {
    let v = initial, left = skip;
    yearly[0].push(v);
    for (let m = 1; m <= months; m++) {
      const toRes = Math.min(left, monthly);
      left -= toRes;
      v = v * Math.exp(mu - (sig * sig) / 2 + sig * gauss()) + monthly - toRes;
      if (m % 12 === 0 || m === months) yearly[Math.ceil(m / 12)].push(v);
    }
    if (goal > 0 && v >= goal) hits++;
  }
  const q = (arr: number[], t: number) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(t * s.length))]; };
  const rows = yearly.filter((r) => r.length).map((r, year) => ({ year, p10: q(r, 0.1), p50: q(r, 0.5), p90: q(r, 0.9) }));
  const invested = initial + Math.max(0, monthly * months - skip);
  return { rows, invested, prob: goal > 0 ? hits / paths : null };
}

/** Aporte mensal necessário para chegar à meta no cenário mediano. */
export function requiredMonthly(goal: number, initial: number, years: number, retPct: number) {
  const n = Math.max(1, Math.round(years * 12));
  const r = Math.pow(1 + retPct / 100, 1 / 12) - 1;
  const fvInitial = initial * Math.pow(1 + r, n);
  if (fvInitial >= goal) return 0;
  return ((goal - fvInitial) * r) / (Math.pow(1 + r, n) - 1);
}

/** Alocação-modelo de um perfil (em %), por classe. */
export function modelWeights(p: ProfileId): Record<ClassKey, number> {
  const m = MODELS[p];
  return Object.fromEntries(CLASSES.map((c, i) => [c.key, m[i]])) as Record<ClassKey, number>;
}
