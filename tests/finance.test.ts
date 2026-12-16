/**
 * Testes financeiros de referência (docs/TESTES_FINANCEIROS.md).
 * Os valores esperados são referências independentes: nunca ficam fixos no código de produção.
 * Rodar: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../lib/finance";
import * as T from "../lib/tools";
import { diagnose, emptyData } from "../lib/pocket";

const near = (got: number, want: number, tol = 0.01, msg?: string) =>
  assert.ok(Math.abs(got - want) <= tol, `${msg ?? ""} esperado ${want}, obtido ${got}`);

test("01 juros compostos: R$ 10.000 a 12% por 5 anos", () => near(F.futureValue(10000, 0.12, 5), 17623.42, 0.005));

test("02 CDB 100% CDI, 252 du / 365 dc, IR 17,5%", () => {
  const g = 10000 * F.cdiGross(0.1365, 1, 252);
  near(g, 1365, 1e-6);
  near(F.netYield(g, 365).net, 1126.125, 1e-6);
});

test("03 CDB 110% CDI, 504 du, prazo > 720 dias", () => {
  const g = 10000 * F.cdiGross(0.1365, 1.1, 504);
  near(10000 + g, 13251.03, 0.01);
  near(10000 + F.netYield(g, 730).net, 12763.38, 0.01);
});

test("04 equivalência LCI 90% → CDB ≈ 107,83% do CDI, e reinserida empata", () => {
  const eq = F.cdiEquivalence({ cdi: 0.1365, days: 365, du: 252, lciPct: 0.9, cdbPct: 1 });
  near(eq.cdbEquivalent * 100, 107.83, 0.005);
  // Reinserindo a taxa com precisão total no simulador, os líquidos empatam
  const r = T.compareFixedIncome({ amount: 10000, days: 365, cdi: 0.1365, cdbPct: eq.cdbEquivalent, lciPct: 0.9, ipca: 0.0482 });
  near(r.cdb.net, r.lci.net, 1e-6, "líquidos");
  // Inversa: a LCI equivalente a esse CDB volta a 90%
  const back = F.cdiEquivalence({ cdi: 0.1365, days: 365, du: 252, lciPct: 0.9, cdbPct: eq.cdbEquivalent });
  near(back.lciEquivalent, 0.9, 1e-9);
});

test("04b equivalência com IOF (15 dias) e LCI de 5% (Lei 15.588/2026)", () => {
  for (const [days, lciTax] of [[15, 0], [400, 0.05], [800, 0]] as const) {
    const eq = F.cdiEquivalence({ cdi: 0.1365, days, lciPct: 0.95, cdbPct: 1, lciTax });
    const r = T.compareFixedIncome({ amount: 5000, days, cdi: 0.1365, cdbPct: eq.cdbEquivalent, lciPct: 0.95, ipca: 0.05, lciTax });
    near(r.cdb.net, r.lci.net, 1e-6, `${days} dias`);
  }
});

test("05 juro real: Selic 13,75% e IPCA 4,82%", () => near(F.realRate(0.1375, 0.0482) * 100, 8.52, 0.005));
test("06 renda passiva perpétua de R$ 5.000 a 6,5% real", () => near(T.passiveIncome({ income: 5000, realRate: 0.065, current: 0, monthly: 0 }).perpetual, 950264.26, 0.01));
test("07 Graham LPA 4,10 VPA 28", () => near(T.graham(4.1, 28), 50.82, 0.005));
test("08 Bazin R$ 2,40 a 6%", () => near(T.bazin(2.4, 0.06), 40, 1e-9));

test("09 financiamento R$ 300 mil, 11,5% a.a. efetivos, 360 meses", () => {
  const i = F.annualToMonthly(0.115);
  near(T.amortize({ pv: 300000, i, n: 360, system: "sac" }).rows[0].payment, 3567.07, 0.005);
  near(T.amortize({ pv: 300000, i, n: 360, system: "price" }).rows[0].payment, 2842.24, 0.005);
  const price = T.amortize({ pv: 300000, i, n: 360, system: "price" });
  near(price.rows.at(-1)!.balance, 0, 0.01, "saldo final");
});

test("10 à vista × parcelado: R$ 1.000, 5% de desconto, 10× R$ 100, CDI 13,65%", () => {
  const r = T.cashVsInstallments({ price: 1000, discount: 0.05, n: 10, installment: 100, firstNow: false, cdi: 0.1365, cdiPct: 1, taxFree: false });
  near(r.cash, 950, 1e-9);
  near(r.pv, 954.66, 0.005);
  near(-r.saving, 4.66, 0.005);
});

test("11 retorno acumulado −10% e +10%", () => near(F.accumulated([-0.1, 0.1]), -0.01, 1e-12));
test("12 marcação a mercado: 6 anos, 13,5% → 14,5%, sem cupom", () => near(10000 * (T.bondPrice(6, 0.145) / T.bondPrice(6, 0.135) - 1), -512.71, 0.005));

test("13 DCF dois estágios", () => {
  const r = T.dcf2({ fcf0: 1200, g1: 0.08, years: 5, g2: 0.04, r: 0.14, netDebt: 3000, shares: 800 })!;
  near(r.perShare, 14.55, 0.005);
  assert.equal(T.dcf2({ fcf0: 1, g1: 0, years: 1, g2: 0.14, r: 0.14, netDebt: 0, shares: 1 }), null, "g ≥ r é bloqueado");
});

test("14 gestão: renda 5.200, gastos 3.830, parcelas 520 → saldo 850", () => {
  const d = emptyData("pessoal");
  near(d.incomes.reduce((s, x) => s + x.amount, 0), 5200, 0);
  near(diagnose("pessoal", d, false).totals.leftover, 850, 1e-9);
});

test("15 inflação implícita: pré 14,13% e IPCA+ 7,51%", () => near(T.breakeven(0.1413, 0.0751) * 100, 6.16, 0.005));

test("IR regressivo nas fronteiras (dias corridos)", () => {
  const cases: Array<[number, number]> = [[1, 0.225], [179, 0.225], [180, 0.225], [181, 0.2], [359, 0.2], [360, 0.2], [361, 0.175], [719, 0.175], [720, 0.175], [721, 0.15]];
  for (const [d, r] of cases) assert.equal(F.irRate(d), r, `${d} dias`);
});

test("IOF regressivo: 1, 15, 29, 30 e 31 dias", () => {
  assert.equal(F.iofRate(1), 0.96); assert.equal(F.iofRate(15), 0.5); assert.equal(F.iofRate(29), 0.03);
  assert.equal(F.iofRate(30), 0); assert.equal(F.iofRate(31), 0); assert.equal(F.iofRate(0), 0); assert.equal(F.iofRate(NaN), 0);
  // Ordem: IOF sobre o bruto, IR sobre (bruto − IOF); o capital não é tributado
  const n = F.netYield(100, 15);
  near(n.iof, 50, 1e-12); near(n.ir, 50 * 0.225, 1e-12); near(n.net, 100 - 50 - 11.25, 1e-12);
  assert.equal(F.netYield(-10, 400).ir, 0, "prejuízo não gera IR");
});

test("CDI: 110% incide na taxa diária (15,11% e não 15,015%)", () => {
  near(F.cdiPctAnnual(0.1365, 1.1) * 100, 15.11, 0.005);
  near(F.cdiPctFor(0.1365, F.cdiPctAnnual(0.1365, 1.1)), 1.1, 1e-12);
});

test("bordas: taxa zero, negativa, inflação negativa, entradas inválidas", () => {
  assert.equal(F.futureValue(1000, 0, 12, 100), 2200);
  near(F.futureValue(1000, -0.01, 2), 980.1, 1e-9);
  near(F.realRate(0.1, -0.02), 1.1 / 0.98 - 1, 1e-12);
  assert.ok(Number.isNaN(F.futureValue(NaN, 0.1, 1)));
  assert.ok(Number.isNaN(F.futureValue(1000, -1, 1)));
  assert.ok(Number.isNaN(F.cagr(100, 0, 1)));
  assert.ok(Number.isNaN(T.graham(-1, 10)), "Graham exige LPA e VPA positivos");
  assert.ok(Number.isNaN(T.gordon(1, 0.1, 0.1)), "Gordon exige k > g");
  near(F.futureValue(1000, 0.01, 12, 100, true), 1000 * 1.01 ** 12 + 100 * ((1.01 ** 12 - 1) / 0.01) * 1.01, 1e-9);
  near(F.futureValue(1e12, 1e-9, 1), 1e12 * (1 + 1e-9), 1e-3);
});

import { SESSIONS, sessionStatus, easter } from "../lib/market-hours";
const at = (iso: string, id: string) => sessionStatus(SESSIONS.find((s) => s.id === id)!, new Date(iso));

test("relógio: B3 em 16/12/2026 vai até 18h (leilão 17h55–18h)", () => {
  assert.equal(at("2026-12-16T17:30:00-03:00", "b3").phase, "open");
  assert.equal(at("2026-12-16T17:57:00-03:00", "b3").phase, "closing");
  assert.equal(at("2026-12-16T18:01:00-03:00", "b3").phase, "closed");
});
test("relógio: B3 em julho (horário de verão dos EUA) vai até 17h", () => {
  assert.equal(at("2026-07-15T16:57:00-03:00", "b3").phase, "closing");
  assert.equal(at("2026-07-15T17:01:00-03:00", "b3").phase, "closed");
});
test("relógio: feriados e intervalos", () => {
  assert.equal(easter(2026), "2026-04-05");
  assert.match(at("2026-12-25T12:00:00-03:00", "b3").detail, /feriado/);
  assert.match(at("2026-11-20T12:00:00-03:00", "b3").detail, /Consciência Negra/);
  assert.match(at("2026-11-26T12:00:00-05:00", "nyse").detail, /Thanksgiving/);
  assert.equal(at("2026-11-27T13:30:00-05:00", "nyse").phase, "closed"); // fechamento antecipado às 13h
  assert.equal(at("2026-12-16T12:00:00+09:00", "tse").phase, "break");
  assert.equal(at("2026-12-16T12:30:00+08:00", "hkex").phase, "break");
  assert.equal(at("2026-12-19T12:00:00-03:00", "b3").detail, "fim de semana");
  assert.equal(at("2026-02-18T11:00:00-03:00", "b3").phase, "closed"); // Cinzas: abre às 13h
  assert.equal(at("2026-02-18T13:30:00-03:00", "b3").phase, "open");
});

test("Raio-X: benchmark com CDI histórico mês a mês e capitalização geométrica", () => {
  const rets = [0.01, 0.02, -0.01];
  const cdi = [0.0107, 0.0097, 0.0101];
  const p = T.performance(rets, 0.1365, cdi)!;
  assert.equal(p.rfHistorical, true);
  near(p.rfCumulative, 1.0107 * 1.0097 * 1.0101 - 1, 1e-12);
  near(p.cumulative, 1.01 * 1.02 * 0.99 - 1, 1e-12);
  const c = T.performance(rets, 0.1365)!;
  assert.equal(c.rfHistorical, false);
  near(c.rfCumulative, Math.pow(1.1365, 3 / 12) - 1, 1e-12);
});

import { classify } from "../lib/news";
test("notícias: política sem mercado não vira 'Bolsa e empresas'", () => {
  assert.notEqual(classify("STF julga ações contra lei eleitoral; resultado sai na semana que vem", "").topic, "Bolsa e empresas");
  assert.equal(classify("Ministro do STF manda prender deputado em operação da PF", "").relevant, false);
  assert.equal(classify("Ibovespa fecha em alta com bancos; ações da Petrobras sobem", "").topic, "Bolsa e empresas");
  assert.equal(classify("PETR4: Petrobras anuncia R$ 10 bi em dividendos", "").topic, "Bolsa e empresas");
  assert.equal(classify("Copom mantém Selic em 13,75%", "").topic, "Juros e inflação");
});
