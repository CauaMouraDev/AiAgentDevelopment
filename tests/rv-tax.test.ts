/** IR de renda variável com compensação de prejuízos. Esperados feitos à mão, conta ao lado. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { darfDue, rvTax, type RVMonth } from "../lib/rv-tax";
import { rulesAt, TAX_RULES } from "../lib/tax-rules";
import { ir5Rate } from "../lib/ir-isentos";
import { plainMath } from "../lib/plain-math";

const m = (month: string, o: Partial<RVMonth>): RVMonth => ({ month, stockSales: 0, stocks: 0, others: 0, daytrade: 0, fii: 0, ...o });

test("prejuízo de um mês abate o lucro tributável do seguinte", () => {
  const r = rvTax([m("2026-01", { stockSales: 30000, stocks: -4000 }), m("2026-02", { stockSales: 50000, stocks: 6000 })]);
  assert.equal(r.rows[1].base.comum, 2000); // 6000 − 4000
  assert.equal(r.rows[1].darf, 300); // 2000 × 15%
  assert.equal(r.totalSaved, 600); // 4000 × 15%
  assert.equal(r.losses.comum, 0);
});

test("limite de R$ 20 mil: exatamente 20.000 é isento, um centavo a mais tributa o lucro inteiro", () => {
  assert.equal(rvTax([m("2026-01", { stockSales: 20000, stocks: 5000 })]).totalTax, 0);
  assert.equal(rvTax([m("2026-01", { stockSales: 20000.01, stocks: 5000 })]).totalTax, 750);
});

test("lucro isento não gasta prejuízo; prejuízo em mês de vendas pequenas é guardado", () => {
  const r = rvTax([m("2026-01", { stockSales: 10000, stocks: -1000 }), m("2026-02", { stockSales: 15000, stocks: 3000 }), m("2026-03", { stockSales: 40000, stocks: 3000 })]);
  assert.equal(r.rows[1].exempt, 3000);
  assert.equal(r.rows[1].losses.comum, 1000);
  assert.equal(r.rows[2].darf, 300); // (3000 − 1000) × 15%
});

test("gavetas não se misturam: comum, day trade e FII", () => {
  const r = rvTax([m("2026-01", { daytrade: -5000, fii: -800 }), m("2026-02", { stockSales: 60000, stocks: 4000, daytrade: 1000, fii: 1000 })]);
  assert.deepEqual(r.rows[1].tax, { comum: 600, daytrade: 0, fii: 40 }); // 4000×15%; DT zerado; (1000−800)×20%
  assert.deepEqual(r.losses, { comum: 0, daytrade: 4000, fii: 0 });
});

test("ETF não tem isenção, e seu prejuízo não é gasto pelo lucro isento em ações", () => {
  assert.equal(rvTax([m("2026-01", { stockSales: 5000, stocks: 500, others: 1000 })]).totalTax, 150);
  assert.equal(rvTax([m("2026-01", { stockSales: 5000, stocks: 500, others: -1000 })]).losses.comum, 1000);
});

test("DARF abaixo de R$ 10 acumula; prejuízo não volta para meses anteriores", () => {
  const r = rvTax([m("2026-01", { others: 40 }), m("2026-02", { others: 60 }), m("2026-03", { others: -500 })]);
  assert.deepEqual(r.rows.map((x) => x.darf), [0, 15, 0]); // 6,00 acumula; 6 + 9 = 15
  assert.equal(r.losses.comum, 500);
});

test("prejuízo inicial e meses fora de ordem", () => {
  const r = rvTax([m("2026-03", { fii: 1000 }), m("2026-02", { fii: -200 })], { fii: 300 });
  assert.equal(r.rows[1].darf, 100); // (1000 − 300 − 200) × 20%
});

test("vencimento: último dia útil do mês seguinte", () => {
  assert.equal(darfDue("2026-01"), "2026-02-27"); // 28/02/2026 é sábado
  assert.equal(darfDue("2026-04"), "2026-05-29"); // 31/05/2026 é domingo
  assert.equal(darfDue("2026-11"), "2026-12-31");
});

test("regras por data: a emissão de LCI decide a alíquota, igual ao cálculo", () => {
  for (const [d, rate] of [["2026-12-31", 0], ["2027-01-01", 0.05]] as const) {
    const r = rulesAt(d).filter((x) => x.id.startsWith("isentos-") && x.basis === "emissão");
    assert.equal(r.length, 1, d);
    assert.equal(r[0].rate, rate);
    assert.equal(ir5Rate(d), rate);
  }
  assert.equal(new Set(TAX_RULES.map((r) => r.id)).size, TAX_RULES.length);
});

test("fórmula em LaTeX vira texto legível e preços em R$ ficam intactos", () => {
  assert.equal(plainMath("A fórmula: \\(M = P(1+i)^n\\)."), "A fórmula: M = P(1+i)ⁿ.");
  assert.equal(plainMath("\\[ \\frac{VF}{VP} \\times 1{,}05^{12} \\]").trim(), "(VF) / (VP) × 1,05¹²");
  const s = "De R$ 10 a R$ 20, com **15%** e [link](/carteira).";
  assert.equal(plainMath(s), s);
});
