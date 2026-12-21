import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAnswer, extractClaims } from "../lib/agent/verify";

const TOOL = JSON.stringify({
  fontes: { cdi: { valor: 14.9, data: "19/12/2026" } },
  resultados: [
    { nome: "CDB 110% CDI", valor_bruto: 13442.31, imposto_de_renda: 602.4, valor_liquido: 12839.91, rentabilidade_liquida_anual_percentual: 13.31 },
    { nome: "LCI 90% CDI", valor_bruto: 12780.55, imposto_de_renda: 0, valor_liquido: 12780.55, rentabilidade_liquida_anual_percentual: 13.05 },
  ],
});

test("extrai R$ e % no formato brasileiro, com escala", () => {
  const c = extractClaims("Rende R$ 12.839,91 (13,31% a.a.) e R$ 10 mil viram mais; IR de 17,5%.");
  assert.deepEqual(c.map((x) => [x.kind, x.value]), [["brl", 12839.91], ["brl", 10000], ["pct", 13.31], ["pct", 17.5]]);
});

test("aceita números das ferramentas, do usuário, regras do IR e diferenças exatas", () => {
  const r = checkAnswer(
    "Com R$ 10 mil, o CDB de 110% do CDI (CDI de 14,9%) chega a R$ 12.839,91 líquidos, R$ 59,36 a mais que a LCI de 90% (R$ 12.780,55). IR de 15%.",
    [TOOL],
    "Quanto rende R$ 10 mil em CDB 110% do CDI contra LCI 90%?",
  );
  assert.deepEqual(r.unverified, []);
  assert.equal(r.checked, 8);
});

test("aponta valor inventado ou arredondado errado", () => {
  const r = checkAnswer("O CDB chega a R$ 12.900,00 líquidos, rendendo 13,80% ao ano.", [TOOL], "CDB 110% do CDI");
  assert.deepEqual(r.unverified, ["R$ 12.900,00", "13,80%"]);
});

test("resposta sem números não gera conferência", () => {
  assert.deepEqual(checkAnswer("P/VP compara o preço da cota com o valor patrimonial.", [], "o que é P/VP"), { checked: 0, unverified: [] });
});

test("lê milhar com espaço, escala k, constantes do FGC e diferença em pontos percentuais", () => {
  const r = checkAnswer(
    "O CDB entrega R$ 12 839,91, 0,26% a.a. acima da LCI (13,31% contra 13,05%). FGC cobre R$ 250 k; diferença de R$ 59,36. Errado: R$ 359,69.",
    [TOOL],
    "",
  );
  assert.deepEqual(r.unverified, ["R$ 359,69"]);
});
