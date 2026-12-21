/** Relógios das bolsas: semana do Natal, Quarta de Cinzas, horário de verão dos EUA e calendário bancário × de negociação. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSIONS, sessionStatus } from "../lib/market-hours";
import { isBusinessDay } from "../lib/calendar";

const b3 = SESSIONS.find((s) => s.id === "b3")!;
const nyse = SESSIONS.find((s) => s.id === "nyse")!;
// instante em Brasília (UTC−3, sem horário de verão desde 2019)
const br = (ymd: string, hh: number, mm = 0) => new Date(`${ymd}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00-03:00`);

test("semana do Natal de 2026 na B3: 24 e 25 sem pregão, 23 aberto até 18h, 31 sem pregão", () => {
  assert.equal(sessionStatus(b3, br("2026-12-23", 17, 30)).open, true); // dezembro: EUA no horário padrão → fecha às 18h
  assert.equal(sessionStatus(b3, br("2026-12-23", 18, 5)).open, false);
  assert.match(sessionStatus(b3, br("2026-12-24", 11)).detail, /feriado/);
  assert.match(sessionStatus(b3, br("2026-12-25", 11)).detail, /feriado/);
  assert.equal(sessionStatus(b3, br("2026-12-28", 11)).open, true);
  assert.match(sessionStatus(b3, br("2026-12-31", 11)).detail, /feriado/);
});

test("Quarta de Cinzas de 2027 (10/02): B3 abre às 13h", () => {
  assert.equal(sessionStatus(b3, br("2027-02-10", 11)).open, false);
  assert.equal(sessionStatus(b3, br("2027-02-10", 13, 30)).open, true);
  assert.match(sessionStatus(b3, br("2027-02-09", 11)).detail, /feriado/); // Carnaval
});

test("horário de verão dos EUA: em julho a B3 fecha às 17h; NYSE segue 9h30–16h em Nova York", () => {
  assert.equal(sessionStatus(b3, br("2027-07-14", 16, 30)).open, true);
  assert.equal(sessionStatus(b3, br("2027-07-14", 17, 10)).open, false);
  // 14/07/2027: Nova York em UTC−4 → 9h30 NY = 10h30 Brasília
  assert.equal(sessionStatus(nyse, br("2027-07-14", 10, 20)).open, false);
  assert.equal(sessionStatus(nyse, br("2027-07-14", 10, 40)).open, true);
});

test("calendário bancário ≠ de negociação: 24/12 e 31/12 são dias úteis bancários sem pregão na B3", () => {
  assert.equal(isBusinessDay("2026-12-24"), true);
  assert.equal(isBusinessDay("2026-12-31"), true);
  assert.equal(isBusinessDay("2026-12-25"), false);
  assert.ok(b3.holiday("2026-12-24") && b3.holiday("2026-12-31"));
});
