/**
 * Casos de referência da especificação (seção 9). Cada esperado vem de uma conta independente escrita aqui
 * (fórmula fechada ou laço próprio), nunca da função sob teste. Dinheiro: tolerância de 1 centavo.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cdiEquivalence, futureValue } from "../lib/finance";
import { amortize, cashVsInstallments, dcf2, passiveIncome, performance, rateShock } from "../lib/tools";
import { cashVsInstallmentsDated } from "../lib/installments";
import { businessDaysBetween } from "../lib/calendar";
import { diagnose, emptyData } from "../lib/pocket";

const cent = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol + 1e-9, `${a.toFixed(4)} ≠ ${b}`);
const d = Math.pow(1.1365, 1 / 252) - 1; // DI diário com CDI de 13,65% a.a.
const im = Math.pow(1.1365, 1 / 12) - 1; // 100% do CDI ao mês

test("1. R$ 10 mil a 12% a.a. por 5 anos = R$ 17.623,42", () => {
  const ref = 10000 * 1.12 ** 5;
  cent(ref, 17623.42);
  cent(futureValue(10000, 0.12, 5), 17623.42);
});

test("2. LCI 90% isenta × CDB com IR 17,5%, 252 DU / 365 dias: empate ≈ 107,83264% do CDI, R$ 1.220,54", () => {
  const lciGain = 10000 * ((1 + 0.9 * d) ** 252 - 1);
  const pTie = (Math.pow(1 + lciGain / 10000 / (1 - 0.175), 1 / 252) - 1) / d;
  cent(lciGain, 1220.54);
  assert.ok(Math.abs(pTie - 1.0783264) < 5e-7, String(pTie));
  const eq = cdiEquivalence({ cdi: 0.1365, days: 365, du: 252, lciPct: 0.9, cdbPct: 1.1 });
  assert.ok(Math.abs(eq.cdbEquivalent - pTie) < 1e-9, `${eq.cdbEquivalent} ≠ ${pTie}`);
  const cdbGainAtTie = 10000 * ((1 + pTie * d) ** 252 - 1) * (1 - 0.175);
  cent(cdbGainAtTie, 1220.54);
});

test("3. À vista 5% × 10 parcelas sem juros (modelo mensal): VP R$ 954,66, à vista vence por R$ 4,66", () => {
  let pv = 0;
  for (let m = 1; m <= 10; m++) {
    const ir = m <= 6 ? 0.225 : 0.2;
    pv += 100 / (1 + ((1 + im) ** m - 1) * (1 - ir));
  }
  cent(pv, 954.66);
  const r = cashVsInstallments({ price: 1000, discount: 0.05, n: 10, installment: 100, firstNow: false, cdi: 0.1365, cdiPct: 1, taxFree: false });
  cent(r.pv, 954.66);
  cent(r.cash - r.pv, -4.66);
  assert.equal(r.winner, "à vista");
});

test("4. Mesma compra com datas (21/12/2026, 1ª em 21/01/2027): DU 21…209, VP R$ 955,06, vantagem R$ 5,06", () => {
  const dues = ["2027-01-21", "2027-02-22", "2027-03-22", "2027-04-22", "2027-05-24", "2027-06-21", "2027-07-21", "2027-08-23", "2027-09-21", "2027-10-21"];
  const du = dues.map((x) => businessDaysBetween("2026-12-21", x));
  const r = cashVsInstallmentsDated({ start: "2026-12-21", price: 1000, discount: 0.05, down: 0, n: 10, installment: 100, firstDue: "2027-01-21", cdi: 0.1365, cdiPct: 1 });
  const rowsDu = r.rows.filter((x) => x.k > 0).map((x) => x.du);
  // DU esperados pela especificação; a validação do calendário fica registrada à parte (docs/verificacao.md)
  const spec = [21, 41, 61, 82, 103, 123, 145, 168, 188, 209];
  assert.deepEqual(rowsDu, spec, `calendário do site: ${rowsDu.join(",")} | contagem direta: ${du.join(",")}`);
  let pv = 0;
  spec.forEach((n, k) => {
    const days = Math.round((Date.parse(r.rows.filter((x) => x.k > 0)[k].paid) - Date.parse("2026-12-21")) / 864e5);
    const ir = days <= 180 ? 0.225 : 0.2;
    pv += 100 / (1 + ((1 + d) ** n - 1) * (1 - ir));
  });
  cent(pv, 955.06);
  cent(r.pv, 955.06);
  cent(r.cash - r.pv, -5.06);
});

test("5. R$ 300 mil, 11,5% a.a. efetivos, 360 meses: SAC inicial R$ 3.567,07; Price R$ 2.842,24", () => {
  const i = 1.115 ** (1 / 12) - 1;
  cent(300000 / 360 + 300000 * i, 3567.07);
  cent((300000 * i) / (1 - (1 + i) ** -360), 2842.24);
  const sac = amortize({ pv: 300000, i, n: 360, system: "sac" });
  const price = amortize({ pv: 300000, i, n: 360, system: "price" });
  cent(sac.rows[0].payment, 3567.07);
  cent(price.rows[0].payment, 2842.24);
  cent(sac.rows.at(-1)!.balance, 0); cent(price.rows.at(-1)!.balance, 0); // saldo final zero
  cent(sac.rows.reduce((s, x) => s + x.amort, 0), 300000); // conservação do principal
});

test("6. DCF: FCFF 1.200 mi, +8% por 5 anos, perpetuidade 4%, WACC 14%, dívida líquida 3.000 mi, 800 mi ações = R$ 14,55", () => {
  let pv = 0, f = 1200;
  for (let t = 1; t <= 5; t++) { f *= 1.08; pv += f / 1.14 ** t; }
  const ref = (pv + (f * 1.04) / (0.14 - 0.04) / 1.14 ** 5 - 3000) / 800;
  cent(ref, 14.55);
  cent(dcf2({ fcf0: 1200, g1: 0.08, years: 5, g2: 0.04, r: 0.14, netDebt: 3000, shares: 800 })!.perShare, 14.55);
  assert.equal(dcf2({ fcf0: 1200, g1: 0.08, years: 5, g2: 0.14, r: 0.14, netDebt: 3000, shares: 800 }), null); // exige r > g
});

test("7. Retornos −10%, +10% e dez meses zerados: acumulado −1%, drawdown máximo −10%", () => {
  const rets = [-0.1, 0.1, ...Array(10).fill(0)];
  const p = performance(rets, 0)!;
  assert.ok(Math.abs(p.cumulative - -0.01) < 1e-12);
  assert.ok(Math.abs(p.maxDD - -0.1) < 1e-12);
});

test("8. R$ 5 mil/mês em perpetuidade a 6,5% reais líquidos a.a. = R$ 950.264,26", () => {
  const ref = 5000 / (1.065 ** (1 / 12) - 1);
  cent(ref, 950264.26);
  cent(passiveIncome({ income: 5000, realRate: 0.065, current: 0, monthly: 0 }).perpetual, 950264.26);
});

test("9. Título sem cupom, R$ 10 mil, 6 anos, 13,5% → 14,5%: −R$ 512,71", () => {
  const ref = 10000 * (1.135 / 1.145) ** 6 - 10000;
  cent(ref, -512.71);
  cent(rateShock(6, 0.135, 0.01, 0).exact * 10000, -512.71);
  // preço decrescente na taxa para fluxos positivos fixos
  assert.ok(rateShock(6, 0.135, 0.01, 0.1).exact < 0 && rateShock(6, 0.135, -0.01, 0.1).exact > 0);
});

test("10. Renda 5.200, gastos 3.830 e parcelas de 520: sobra 850 (1.370 se as parcelas já estiverem nos gastos)", () => {
  const base = emptyData("pessoal");
  const data = {
    ...base,
    incomes: [{ id: "a", label: "Salário", amount: 5200 }],
    expenses: [{ id: "b", label: "Gastos do mês", amount: 3830, category: "Outros", essential: true, fixed: true }],
    debts: [{ id: "c", label: "Parcelas", balance: 5200, rate: 0, payment: 520 }],
  } as typeof base;
  assert.equal(diagnose("pessoal", data, false).totals.leftover, 850);
  const sem = { ...data, debts: [] } as typeof base;
  assert.equal(diagnose("pessoal", sem, false).totals.leftover, 1370);
});

test("gestão de risco: perda no stop, salto de abertura, stop igual à entrada, alvo invertido e limite do capital", async () => {
  const { positionSize } = await import("../lib/tools");
  const r = positionSize({ capital: 10000, riskPct: 0.01, entry: 20, stop: 19, target: 23 });
  assert.equal(r.qty, 100); // 100 ÷ (20 − 19)
  cent(r.lossMoney, 100);
  cent(r.gapLoss, 100 * (1 + 20 * 0.05)); // abre 5% além do stop
  assert.equal(positionSize({ capital: 10000, riskPct: 0.01, entry: 20, stop: 20 }).validStop, false);
  assert.equal(positionSize({ capital: 10000, riskPct: 0.01, entry: 20, stop: 19, target: 18 }).validStop, false);
  const cap = positionSize({ capital: 1000, riskPct: 0.5, entry: 20, stop: 19.9 });
  assert.ok(cap.limitedByCapital && cap.qty * 20 <= 1000); // sem alavancagem
  const short = positionSize({ capital: 10000, riskPct: 0.01, entry: 20, stop: 21, target: 17 });
  assert.equal(short.long, false); assert.equal(short.rr, 3);
});

test("Monte Carlo: volatilidade zero reproduz os juros compostos; mesma semente = mesmo resultado", async () => {
  const { monteCarlo } = await import("../lib/tools");
  const i = 1.08 ** (1 / 12) - 1; // 8% a.a. efetivos
  let ref = 10000;
  for (let t = 1; t <= 120; t++) ref = ref * (1 + i) + 500; // aporte ao fim de cada mês, laço próprio
  const r = monteCarlo({ initial: 10000, monthly: 500, years: 10, mu: 0.08, vol: 0, goal: 1, paths: 50, seed: 7 })!;
  cent(r.p5, ref); cent(r.p50, ref); cent(r.p90, ref);
  const a = monteCarlo({ initial: 10000, monthly: 500, years: 10, mu: 0.08, vol: 0.2, goal: 150000, paths: 500, seed: 11 })!;
  const b = monteCarlo({ initial: 10000, monthly: 500, years: 10, mu: 0.08, vol: 0.2, goal: 150000, paths: 500, seed: 11 })!;
  assert.equal(a.p50, b.p50);
});

test("renda passiva: juro real zero ou negativo não tem perpetuidade finita; com prazo, há solução", async () => {
  const { passiveIncome } = await import("../lib/tools");
  assert.equal(passiveIncome({ income: 5000, realRate: 0, current: 0, monthly: 0 }).perpetual, Infinity);
  assert.equal(passiveIncome({ income: 5000, realRate: -0.01, current: 0, monthly: 0 }).perpetual, Infinity);
  cent(passiveIncome({ income: 5000, realRate: 0, current: 0, monthly: 0, years: 10 }).depleting!, 600000); // 5.000 × 120
});
