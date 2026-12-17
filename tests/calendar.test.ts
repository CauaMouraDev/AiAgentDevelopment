import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonthsYmd, businessDaysBetween, holidayName, isBusinessDay, nationalHolidays, nextBusinessDay } from "../lib/calendar";
import { cashVsInstallmentsDated, netFactorBetween } from "../lib/installments";
import { cdiGross } from "../lib/finance";

test("feriados nacionais 2026 por regra (Páscoa em 05/04/2026)", () => {
  const h = nationalHolidays(2026);
  assert.equal(h.size, 13);
  assert.equal(holidayName("2026-02-16"), "Carnaval");
  assert.equal(holidayName("2026-02-17"), "Carnaval");
  assert.equal(holidayName("2026-04-03"), "Sexta-feira Santa");
  assert.equal(holidayName("2026-06-04"), "Corpus Christi");
  assert.ok(holidayName("2026-11-20"));
  assert.equal(holidayName("2026-12-24"), null); // véspera de Natal não é feriado bancário
  assert.equal(holidayName("2023-11-20"), null); // Consciência Negra nacional só a partir de 2024
});

test("dias úteis: convenção início inclusivo, fim exclusivo", () => {
  assert.equal(businessDaysBetween("2026-12-14", "2026-12-15"), 1); // seg → ter
  assert.equal(businessDaysBetween("2026-12-18", "2026-12-21"), 1); // sex → seg
  assert.equal(businessDaysBetween("2026-12-21", "2026-12-28"), 4); // Natal (sex 25) fora
  assert.equal(businessDaysBetween("2026-12-28", "2026-12-28"), 0);
  assert.equal(isBusinessDay("2026-12-25"), false);
  assert.equal(nextBusinessDay("2026-12-25"), "2026-12-28");
  assert.equal(addMonthsYmd("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonthsYmd("2028-01-31", 1), "2028-02-29");
});

test("fator líquido entre datas: IOF antes de 30 dias e IR regressivo", () => {
  const a = netFactorBetween("2026-12-17", "2027-01-11", 0.1365, 1); // 25 dias corridos
  assert.equal(a.days, 25);
  assert.equal(a.du, businessDaysBetween("2026-12-17", "2027-01-11"));
  const g = cdiGross(0.1365, 1, a.du);
  const iof = g * 0.16; // IOF do 25º dia = 16% (Decreto 6.306/2007, anexo)
  assert.ok(Math.abs(a.factor - (1 + (g - iof) * (1 - 0.225))) < 1e-12);
  const isento = netFactorBetween("2026-12-17", "2027-06-17", 0.1365, 0.9, 0, false);
  assert.ok(Math.abs(isento.factor - (1 + cdiGross(0.1365, 0.9, isento.du))) < 1e-12);
});

test("à vista × parcelado com datas: valor presente, saldo final e CDI de equilíbrio", () => {
  const r = cashVsInstallmentsDated({ start: "2026-12-17", price: 3000, discount: 0.05, down: 0, n: 10, installment: 300, firstDue: "2027-01-17", cdi: 0.1365, cdiPct: 1 });
  assert.equal(r.rows.length, 10);
  assert.equal(r.rows[0].paid, "2027-01-18"); // 17/01/2027 é domingo → segunda
  const pv = r.rows.reduce((s, x) => s + x.reserve, 0);
  assert.ok(Math.abs(pv - r.pv) < 1e-9);
  assert.ok(Math.abs(r.saving - (2850 - r.pv)) < 1e-9);
  assert.ok(Math.abs(r.rows.at(-1)!.balanceAfter - Math.max(0, r.finalSurplus)) < 1e-6);
  // No CDI de equilíbrio o valor presente das parcelas iguala o preço à vista
  const eq = cashVsInstallmentsDated({ start: "2026-12-17", price: 3000, discount: 0.05, down: 0, n: 10, installment: 300, firstDue: "2027-01-17", cdi: r.breakevenCdi, cdiPct: 1 });
  assert.ok(Math.abs(eq.pv - 2850) < 0.01);
  // Entrada paga no ato não rende; cashback reduz a 1ª parcela
  const d = cashVsInstallmentsDated({ start: "2026-12-17", price: 3000, discount: 0, down: 500, n: 5, installment: 500, firstDue: "2027-01-17", cashback: 0.01, cdi: 0.1365, cdiPct: 1 });
  assert.equal(d.rows[0].label, "Entrada");
  assert.equal(d.rows[0].reserve, 500);
  assert.ok(Math.abs(d.rows[1].payment - (500 - 25)) < 1e-9);
});
