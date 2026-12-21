import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtPts, fmtQuote } from "../lib/format";

const n = (s: string) => s.replace(/\s/g, " ");

test("cotação: valor cheio com centavos, sem abreviar", () => {
  assert.equal(n(fmtQuote(252134.56)), "R$ 252.134,56");
  assert.equal(n(fmtQuote(5.6676)), "R$ 5,67");
  assert.equal(n(fmtQuote(0.5432)), "R$ 0,5432");
  assert.equal(n(fmtQuote(0.00001234)), "R$ 0,00001234");
  assert.equal(fmtQuote(null), "—");
  assert.equal(fmtQuote(Number.NaN), "—");
});

test("pontos de índice com duas casas", () => {
  assert.equal(fmtPts(165026.37), "165.026,37 pts");
  assert.equal(fmtPts(165026), "165.026,00 pts");
});
