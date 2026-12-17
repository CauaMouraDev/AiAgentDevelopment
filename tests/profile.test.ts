import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPortfolio, capacityScore, finalScore, modelWeights, PROFILES, toleranceScore, type Answers } from "../lib/portfolio";

let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed / 2 ** 31; };
const pick = (n: number) => Math.floor(rnd() * n);
const randomAnswers = (): Answers => ({
  idade: pick(5), renda: pick(30000), gastos: pick(20000), reserva: pick(200000), estabilidade: pick(4), dependentes: pick(3), dividas: pick(3),
  objetivo: pick(5), prazo: [0, 1, 2, 3, 5, 8, 10, 20, 40][pick(9)], inicial: pick(500000), aporte: pick(5000), meta: pick(2_000_000), resgates: pick(3),
  queda: pick(4), perdaMax: pick(5), cenario: pick(3), experiencia: pick(4), conhecimento: pick(3),
  exterior: rnd() < 0.5, cripto: rnd() < 0.5, rendaMensal: rnd() < 0.5, isencao: rnd() < 0.5,
});

test("perfil: 5.000 respostas aleatórias — pontuações em 0..100 e carteiras que somam 100%", () => {
  for (let i = 0; i < 5000; i++) {
    const a = randomAnswers(); const b = buildPortfolio(a);
    for (const s of [b.score, b.capacity, b.tolerance]) assert.ok(s >= 0 && s <= 100);
    const w = Object.values(b.weights);
    assert.ok(w.every((v) => v >= 0), "peso negativo");
    assert.ok(Math.abs(w.reduce((x, y) => x + y, 0) - 100) < 0.051, `classes somam ${w.reduce((x, y) => x + y, 0)}`);
    assert.ok(b.subs.every((s) => s.pct >= 0), "subclasse negativa");
    assert.ok(Math.abs(b.subs.reduce((x, s) => x + s.pct, 0) - 100) < 0.051, "subclasses não somam 100");
    if (!a.cripto) assert.equal(b.weights.cripto, 0);
    if (!a.exterior) assert.equal(b.weights.intl, 0);
    const risky = b.weights.acoes + b.weights.fiis + b.weights.intl + b.weights.cripto;
    if (a.prazo < 2) assert.ok(risky < 0.051);
    else if (a.prazo < 5) assert.ok(risky <= 25.05);
    assert.ok(b.investable >= 0 && b.investable <= a.inicial);
  }
});

test("perfil: mais tolerância nunca reduz a pontuação; máximos somam 100", () => {
  const max: Answers = { idade: 0, renda: 10000, gastos: 1000, reserva: 1e9, estabilidade: 3, dependentes: 0, dividas: 0, objetivo: 4, prazo: 30, inicial: 0, aporte: 0, meta: 0, resgates: 0, queda: 3, perdaMax: 4, cenario: 2, experiencia: 3, conhecimento: 2, exterior: true, cripto: true, rendaMensal: false, isencao: false };
  assert.equal(capacityScore(max), 100); assert.equal(toleranceScore(max), 100); assert.equal(finalScore(max), 100);
  for (let i = 0; i < 2000; i++) {
    const a = randomAnswers();
    const up = { ...a, queda: Math.min(3, a.queda + 1) };
    assert.ok(finalScore(up) >= finalScore(a));
  }
  for (const p of PROFILES) assert.equal(Object.values(modelWeights(p.id)).reduce((x, y) => x + y, 0), 100);
});
