import { test } from "node:test";
import assert from "node:assert/strict";
import { accumulate } from "../lib/macro";

test("acumulado de variações mensais é composto, não somado", () => {
  assert.ok(Math.abs(accumulate([1, 1]) - 2.01) < 1e-12);
  assert.ok(Math.abs(accumulate(Array(12).fill(0.5)) - 6.1677811864) < 1e-8);
  assert.equal(accumulate([]), 0);
});
