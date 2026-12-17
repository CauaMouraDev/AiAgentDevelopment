import { test } from "node:test";
import assert from "node:assert/strict";
import { cholesky, monteCarlo } from "../lib/tools";

test("Cholesky: L·Lᵀ reconstrói a correlação e rejeita matriz inválida", () => {
  const m = [[1, 0.2, -0.1], [0.2, 1, 0.3], [-0.1, 0.3, 1]];
  const L = cholesky(m)!;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    let s = 0; for (let k = 0; k < 3; k++) s += L[i][k] * L[j][k];
    assert.ok(Math.abs(s - m[i][j]) < 1e-12);
  }
  assert.equal(cholesky([[1, 0.95, -0.95], [0.95, 1, 0.95], [-0.95, 0.95, 1]]), null);
  assert.equal(monteCarlo({ initial: 1, monthly: 0, years: 1, mu: 0, vol: 0, goal: 1, assets: [{ name: "a", weight: 1, mu: 0, vol: 0.1 }, { name: "b", weight: 1, mu: 0, vol: 0.1 }, { name: "c", weight: 1, mu: 0, vol: 0.1 }], corr: [[1, 0.95, -0.95], [0.95, 1, 0.95], [-0.95, 0.95, 1]] }), null);
});

test("Monte Carlo com classes: sem volatilidade reproduz a conta determinística rebalanceada", () => {
  const assets = [{ name: "RF", weight: 50, mu: 0.05, vol: 0 }, { name: "BR", weight: 30, mu: 0.08, vol: 0 }, { name: "EX", weight: 20, mu: 0.06, vol: 0 }];
  const s = monteCarlo({ initial: 10000, monthly: 500, years: 10, mu: 0, vol: 0, goal: 0, paths: 200, assets, corr: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] })!;
  const r = 0.5 * (Math.pow(1.05, 1 / 12) - 1) + 0.3 * (Math.pow(1.08, 1 / 12) - 1) + 0.2 * (Math.pow(1.06, 1 / 12) - 1);
  let v = 10000; for (let t = 0; t < 120; t++) v = v * (1 + r) + 500;
  assert.ok(Math.abs(s.p50 - v) < 1e-6 && Math.abs(s.p10 - v) < 1e-6);
  assert.ok(Math.abs(s.portfolio!.mu - 0.061) < 1e-12); // 0,5·5% + 0,3·8% + 0,2·6%
});

test("Monte Carlo 10.000 trajetórias: convergência e erro padrão", () => {
  const assets = [{ name: "RF", weight: 50, mu: 0.055, vol: 0.04 }, { name: "BR", weight: 30, mu: 0.06, vol: 0.25 }, { name: "EX", weight: 20, mu: 0.05, vol: 0.18 }];
  const corr = [[1, 0.2, -0.1], [0.2, 1, 0.3], [-0.1, 0.3, 1]];
  const s = monteCarlo({ initial: 50000, monthly: 1500, years: 20, mu: 0, vol: 0, goal: 1_000_000, paths: 10000, assets, corr })!;
  assert.equal(s.paths, 10000);
  assert.ok(s.probSe < 0.006); // √(p(1−p)/N) ≤ 0,005
  assert.ok(Math.abs(s.halfProbGoal - s.probGoal) < 0.02);
  assert.ok(Math.abs(s.halfP50 / s.p50 - 1) < 0.02);
  // volatilidade da carteira menor que a soma ponderada (diversificação)
  assert.ok(s.portfolio!.vol < 0.5 * 0.04 + 0.3 * 0.25 + 0.2 * 0.18);
});
