/** Lotes, resgates parciais e taxa de empate numérica. Esperados calculados à parte, com fórmulas próprias. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { breakEvenCdiPct, redeemGross, redeemNet, solveBreakEven, toLots } from "../lib/rf-lots";
import { businessDaysBetween } from "../lib/calendar";

const CDI = 0.1365, d = Math.pow(1 + CDI, 1 / 252) - 1;
const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const fac = (from: string, to: string, pct = 1) => (1 + pct * d) ** businessDaysBetween(from, to);

test("dois lotes: cada um paga IR pela sua própria faixa", () => {
  const lots = toLots([{ date: "2026-01-05", principal: 1000 }, { date: "2026-10-05", principal: 1000 }]);
  const r = redeemGross(lots, { cdi: CDI, pct: 1 }, "2027-01-05", Infinity, { tax: { regime: "regressivo" } });
  const g1 = 1000 * fac("2026-01-05", "2027-01-05") - 1000, g2 = 1000 * fac("2026-10-05", "2027-01-05") - 1000;
  assert.deepEqual(r.rows.map((x) => x.irRate), [0.175, 0.225]); // 365 dias e 92 dias
  near(r.ir, g1 * 0.175 + g2 * 0.225);
  near(r.cost, 2000);
  assert.equal(r.remaining.length, 0);
});

test("resgate parcial não tributa o principal nem tributa duas vezes o mesmo rendimento", () => {
  const lots = toLots([{ date: "2026-01-05", principal: 10000 }]);
  const m = { cdi: CDI, pct: 1.1 }, tax = { regime: "regressivo" as const };
  const total = redeemGross(lots, m, "2027-01-05", Infinity, { tax });
  const part = redeemGross(lots, m, "2027-01-05", total.gross * 0.4, { tax });
  const rest = redeemGross(part.remaining, m, "2027-01-05", Infinity, { tax });
  near(part.ir + rest.ir, total.ir, 1e-8); // soma dos IRs = IR do resgate total
  near(part.cost + rest.cost, 10000, 1e-8); // custo conservado
  near(part.cost, 4000, 1e-8);
  // depois do resgate parcial, o restante continua rendendo com o custo que sobrou
  const later = redeemGross(part.remaining, m, "2027-07-05", Infinity, { tax });
  near(later.cost, 6000, 1e-8);
  near(later.gross, 6000 * fac("2026-01-05", "2027-07-05", 1.1), 1e-6);
});

test("ordem de resgate: FIFO tira do lote antigo (menor IR); proporcional divide", () => {
  const lots = toLots([{ date: "2025-01-06", principal: 1000 }, { date: "2026-12-01", principal: 1000 }]);
  const m = { cdi: CDI, pct: 1 }, tax = { regime: "regressivo" as const };
  const fifo = redeemGross(lots, m, "2027-01-05", 500, { tax, order: "fifo" });
  assert.equal(fifo.rows.length, 1); assert.equal(fifo.rows[0].irRate, 0.15);
  const prop = redeemGross(lots, m, "2027-01-05", 500, { tax, order: "proporcional" });
  assert.equal(prop.rows.length, 2);
  near(prop.gross, 500, 1e-9);
});

test("resgate em valor líquido acha o bruto; saldo insuficiente é sinalizado", () => {
  const lots = toLots([{ date: "2026-01-05", principal: 10000 }]);
  const m = { cdi: CDI, pct: 1 }, tax = { regime: "regressivo" as const };
  const r = redeemNet(lots, m, "2027-01-05", 3000, { tax });
  assert.ok(r.ok); near(r.net, 3000, 1e-6);
  const no = redeemNet(lots, m, "2027-01-05", 1e6, { tax });
  assert.equal(no.ok, false);
});

test("IOF por dia corrido (1, 15, 29, 30, 31) e IR sobre o rendimento menos o IOF", () => {
  const iofAt = (to: string) => redeemGross(toLots([{ date: "2026-12-01", principal: 1000 }]), { cdi: CDI, pct: 1 }, to, Infinity, { tax: { regime: "regressivo" } }).rows[0];
  const r1 = iofAt("2026-12-02"), r15 = iofAt("2026-12-16"), r29 = iofAt("2026-12-30"), r30 = iofAt("2026-12-31"), r31 = iofAt("2027-01-01");
  near(r1.iof, r1.gain * 0.96); near(r15.iof, r15.gain * 0.5); near(r29.iof, r29.gain * 0.03);
  assert.equal(r30.iof, 0); assert.equal(r31.iof, 0);
  near(r15.ir, (r15.gain - r15.iof) * 0.225);
});

test("taxa de empate numérica bate com a fórmula fechada e diferencia 'nenhuma' e 'qualquer'", () => {
  // LCI 90% isenta × CDB tributado, 1 ano de datas reais: fechada = ((1 + ganhoLCI/(1−IR))^(1/DU) − 1)/d
  const start = "2026-12-21", end = "2027-12-21", du = businessDaysBetween(start, end);
  const lci = (1 + 0.9 * d) ** du - 1;
  const closed = (Math.pow(1 + lci / (1 - 0.175), 1 / du) - 1) / d;
  const r = breakEvenCdiPct({ principal: 10000, start, end, cdi: CDI, ref: { pct: 0.9, tax: { regime: "isento" }, iof: false }, other: { tax: { regime: "regressivo" } } });
  assert.equal(r.status, "unica");
  if (r.status === "unica") near(r.value, closed, 1e-8);
  // Limite de busca até 100% do CDI contra uma LCI de 150%: nenhuma taxa do intervalo empata
  const none = breakEvenCdiPct({ principal: 10000, start, end, cdi: CDI, ref: { pct: 1.5, tax: { regime: "isento" }, iof: false }, other: { tax: { regime: "regressivo" } }, bounds: [0, 1] });
  assert.equal(none.status, "nenhuma");
  assert.equal(solveBreakEven(() => 0).status, "qualquer");
});
