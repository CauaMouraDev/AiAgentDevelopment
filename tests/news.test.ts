import { test } from "node:test";
import assert from "node:assert/strict";
import { classify } from "../lib/news";

test("notícias fora de finanças ficam de fora", () => {
  assert.equal(classify("Prefeitura faz balanço de obras e investimentos de 2026", "").relevant, false);
  assert.equal(classify("EUA lançam ataque contra alvos em Cuba", "").relevant, false);
  assert.equal(classify("Rússia e Ucrânia retomam negociações de paz", "").relevant, false);
  assert.equal(classify("Corinthians vence clássico no campeonato", "").relevant, false);
});

test("notícias de mercado continuam", () => {
  assert.deepEqual(classify("Dólar abre em alta de olho em ata do Fed e tensões entre EUA e Cuba", ""), { topic: "Câmbio e internacional", relevant: true });
  assert.deepEqual(classify("Trump anuncia novas tarifas sobre produtos da China", ""), { topic: "Câmbio e internacional", relevant: true });
  assert.equal(classify("Haddad diz que governo vai cumprir meta fiscal", "").relevant, true);
  assert.equal(classify("Governo irá cortar impostos sobre combustíveis", "").relevant, true);
  assert.equal(classify("Ibovespa fecha em alta com Petrobras", "").topic, "Bolsa e empresas");
});
