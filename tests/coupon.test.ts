import { test } from "node:test";
import assert from "node:assert/strict";
import { COUPON_SEMI, kindOf, scheduleOf, simulateCouponBond } from "../lib/coupon-bonds";

test("cupons semestrais: taxas e datas contadas a partir do vencimento", () => {
  assert.ok(Math.abs(COUPON_SEMI["NTN-F"] - 0.0488088) < 1e-6);
  assert.ok(Math.abs(COUPON_SEMI["NTN-B"] - 0.0295630) < 1e-6);
  const d = scheduleOf("NTN-B", "2035-05-15", "2026-12-17");
  assert.equal(d[0], "2027-05-15");
  assert.equal(d.at(-1), "2035-05-15");
  assert.equal(d.length, 17);
  const f = scheduleOf("NTN-F", "2035-01-01", "2026-12-17");
  assert.equal(f[0], "2027-01-01");
  assert.equal(f.length, 17);
  const r = scheduleOf("RENDA", "2084-12-15", "2026-12-17");
  assert.equal(r.length, 240); assert.equal(r[0], "2065-01-15"); assert.equal(r.at(-1), "2084-12-15");
  assert.equal(scheduleOf("EDUCA", "2034-12-15", "2026-12-17").length, 60);
  assert.equal(scheduleOf("EDUCA", "2031-12-15", "2026-12-17")[0], "2027-01-15"); // Educa+ 2027 na vitrine: vence 15/12/2031
  assert.equal(kindOf("Tesouro IPCA+ com Juros Semestrais 2035"), "NTN-B");
  assert.equal(kindOf("Tesouro Prefixado com Juros Semestrais 2035"), "NTN-F");
  assert.equal(kindOf("Tesouro Renda+ Aposentadoria Extra 2065"), "RENDA");
  assert.equal(kindOf("Tesouro IPCA+ 2035"), null);
});

test("simulação NTN-B: custo dos lotes soma o aplicado, IR por cupom, pagamento em dia útil", () => {
  const s = simulateCouponBond({ kind: "NTN-B", start: "2026-12-17", maturity: "2035-05-15", amount: 10000, rate: 0.075, ipca: 0.045, reinvest: 0.1365 })!;
  assert.ok(Math.abs(s.rows.reduce((a, r) => a + r.cost, 0) - 10000) < 1e-6);
  assert.equal(s.rows[0].paid, "2027-05-17"); // 15/05/2027 é sábado
  assert.equal(s.rows[0].kind, "cupom");
  assert.equal(s.rows.at(-1)!.kind, "cupom + principal");
  const first = s.rows[0];
  assert.ok(Math.abs(first.ir - (first.gross - first.cost) * 0.225) < 1e-9); // 151 dias corridos ≤ 180 → 22,5%
  assert.ok(s.finalValue > s.netTotal); // reaplicar rende
  assert.ok(s.zero! > 0);
});
