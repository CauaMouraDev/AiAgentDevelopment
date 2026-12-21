/**
 * P0 — calculadora e FinAgent precisam dar o mesmo número.
 * Caso histórico (21/12/2026): "Quanto rende R$ 10 mil em um CDB de 110% do CDI por 2 anos, líquido de IR?"
 * chat R$ 12.744,18 × calculadora R$ 12.763,38. Referência independente (sem usar o código testado):
 *   d = 1,1365^(1/252) − 1; bruto = 10000 × (1 + 1,1·d)^504 = 13.251,0308…; IR 15% × 3.251,0308 = 487,6546…;
 *   líquido = 12.763,3762… → R$ 13.251,03 / R$ 487,65 / R$ 12.763,38.
 * O valor errado do chat (12.744,18) = 10000 × 1,15015² com IR 15%: 13,65% × 1,10 em vez do DI diário.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { simulateRF, type RFResult } from "../lib/rf-core";
import { parseAmount, parseRFQuestion } from "../lib/agent/intent-rf";
import { compareFixedIncome } from "../lib/tools";
import { simulacaoRendaFixa } from "../lib/agent/tools";

const CDI = 0.1365;
const ref = (() => {
  const d = Math.pow(1.1365, 1 / 252) - 1;
  const gross = 10000 * Math.pow(1 + 1.1 * d, 504);
  const ir = (gross - 10000) * 0.15;
  return { gross, ir, net: gross - ir };
})();
const ok = (r: ReturnType<typeof simulateRF>) => { assert.ok(r.ok, JSON.stringify(r)); return r as RFResult; };
const near = (a: number, b: number, tol = 0.005) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test("referência independente bate com os valores de aceitação", () => {
  near(ref.gross, 13251.03); near(ref.ir, 487.65); near(ref.net, 12763.38);
});

test("núcleo: 110% do CDI, 504 DU / 730 corridos, IR 15% → 13.251,03 / 487,65 / 12.763,38", () => {
  const r = ok(simulateRF({ principal: 10000, term: { unit: "anos", n: 2 }, start: "2026-12-21", indexer: { type: "cdi_pct", pct: 1.1 }, market: { cdi: CDI }, tax: { regime: "regressivo" } }));
  assert.equal(r.businessDays, 504); assert.equal(r.calendarDays, 730); assert.equal(r.irRate, 0.15); assert.equal(r.iof, 0);
  near(r.grossBalance, ref.gross, 1e-6); near(r.ir, ref.ir, 1e-6); near(r.netBalance, ref.net, 1e-6);
  assert.deepEqual([r.cents.grossBalance, r.cents.ir, r.cents.netBalance], [13251.03, 487.65, 12763.38]);
  // ganho e saldo são campos distintos; o ganho não é somado de novo ao montante
  near(r.netGain, r.netBalance - 10000, 1e-9);
  assert.equal(r.endDate, "2028-12-21");
});

test("calculadora (/ferramentas) usa o mesmo núcleo e dá o mesmo líquido", () => {
  const c = compareFixedIncome({ amount: 10000, days: 730, cdi: CDI, cdbPct: 1.1, lciPct: 0.9, ipca: 0.0482 });
  near(10000 + c.cdb.net, ref.net, 1e-6);
  near(c.cdb.ir, ref.ir, 1e-6);
});

test("110% do CDI ≠ CDI + 1,10 p.p. ≠ prefixado 11%", () => {
  const base = { principal: 10000, term: { unit: "anos" as const, n: 1 }, start: "2026-12-21", market: { cdi: CDI }, tax: { regime: "isento" as const } };
  const a = ok(simulateRF({ ...base, indexer: { type: "cdi_pct", pct: 1.1 } })).grossBalance;
  const b = ok(simulateRF({ ...base, indexer: { type: "cdi_spread", spread: 0.011 } })).grossBalance;
  const c = ok(simulateRF({ ...base, indexer: { type: "prefixado", rate: 0.11 } })).grossBalance;
  near(b, 10000 * 1.1365 * 1.011, 1e-6);
  near(c, 11100, 1e-6);
  assert.ok(a !== b && b !== c);
});

test("cinco paráfrases da pergunta dão o mesmo cenário e o mesmo resultado", () => {
  const qs = [
    "Quanto rende R$ 10 mil em um CDB de 110% do CDI por 2 anos, líquido de IR?",
    "quanto rendem 10k num cdb 110% do cdi em 2 anos?",
    "Se eu aplicar R$ 10.000,00 em CDB que paga 110% do CDI, quanto tenho depois de 2 anos líquido?",
    "CDB 110% do CDI, 24 meses, R$10.000: qual o valor líquido?",
    "Tenho 10 mil reais para um CDB de 110 % do CDI durante 2 anos. Quanto fica?",
  ];
  for (const q of qs) {
    const it = parseRFQuestion(q);
    assert.ok(it, q);
    assert.equal(it!.principal, 10000, q);
    assert.deepEqual(it!.indexer, { type: "cdi_pct", pct: 1.1 }, q);
    const r = ok(simulateRF({ principal: it!.principal, term: it!.term, start: "2026-12-21", indexer: it!.indexer, market: { cdi: CDI }, tax: it!.tax }));
    assert.deepEqual([r.cents.grossBalance, r.cents.ir, r.cents.netBalance], [13251.03, 487.65, 12763.38], q);
  }
});

test("leitura de valores: 10k, 10.000,00, R$ 1,5 milhão, 10 mil reais", () => {
  assert.equal(parseAmount("10k"), 10000);
  assert.equal(parseAmount("R$ 10.000,00"), 10000);
  assert.equal(parseAmount("R$ 1,5 milhão"), 1_500_000);
  assert.equal(parseAmount("10 mil reais"), 10000);
  assert.equal(parseAmount("R$ 2.500,50"), 2500.5);
});

test("perguntas ambíguas ou de comparação não são lidas como uma simulação única", () => {
  assert.equal(parseRFQuestion("CDB 110% do CDI ou LCI 90% do CDI em 2 anos com R$ 10 mil?"), null);
  assert.equal(parseRFQuestion("Quanto rende um CDB de 110% do CDI por 2 anos?"), null); // falta o valor
  assert.equal(parseRFQuestion("Quanto rende R$ 10 mil em CDB de 110% do CDI?"), null); // falta o prazo
});

test("ferramenta do chat (simular_renda_fixa) devolve os mesmos números em cenário congelado", async () => {
  const out = simulacaoRendaFixa({
    valor: 10000, prazo_quantidade: 2, prazo_unidade: "anos", indexador: "percentual_cdi", taxa_percentual: 110,
    tributacao: "regressivo", convencao: "simplificada", data_inicio: "2026-12-21",
  }, { cdi: 0.1365, ipca: 0.0482, ref: "teste congelado", source: "cenário congelado de teste" }) as any;
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(out.valores.bruto, 13251.03); assert.equal(out.valores.ir, 487.65); assert.equal(out.valores.liquido, 12763.38);
  assert.equal(out.dias_uteis, 504); assert.equal(out.dias_corridos, 730); assert.equal(out.aliquota_ir_percentual, 15);
});

test("IR por faixa: 180/181, 360/361, 720/721 dias corridos", () => {
  const r = (dc: number) => ok(simulateRF({ principal: 1000, term: { unit: "dias", n: dc }, start: "2026-12-21", indexer: { type: "prefixado", rate: 0.1 }, market: { cdi: CDI }, tax: { regime: "regressivo" } })).irRate;
  assert.deepEqual([179, 180, 181, 359, 360, 361, 719, 720, 721].map(r), [0.225, 0.225, 0.2, 0.2, 0.2, 0.175, 0.175, 0.175, 0.15]);
});

test("IOF só antes de 30 dias e deduzido antes do IR; principal nunca tributado", () => {
  const s = (dc: number) => ok(simulateRF({ principal: 1000, term: { unit: "dias", n: dc }, start: "2026-12-21", indexer: { type: "prefixado", rate: 0.1 }, market: { cdi: CDI }, tax: { regime: "regressivo" } }));
  const d1 = s(1), d29 = s(29), d30 = s(30);
  assert.equal(d1.iofRate, 0.96); assert.equal(d29.iofRate, 0.03); assert.equal(d30.iofRate, 0);
  near(d1.irBase, d1.grossGain - d1.iof, 1e-12);
  // prefixado negativo: perda não gera imposto e o principal não é tributado
  const neg = ok(simulateRF({ principal: 1000, term: { unit: "dias", n: 400 }, start: "2026-12-21", indexer: { type: "prefixado", rate: -0.05 }, market: { cdi: CDI }, tax: { regime: "regressivo" } }));
  assert.equal(neg.ir, 0); assert.equal(neg.iof, 0);
});

test("calendário real: 21/12/2026 + 2 anos = 21/12/2028, 731 corridos (29/02/2028)", () => {
  const r = ok(simulateRF({ principal: 10000, term: { unit: "anos", n: 2 }, convention: "calendario", start: "2026-12-21", indexer: { type: "cdi_pct", pct: 1.1 }, market: { cdi: CDI }, tax: { regime: "regressivo" } }));
  assert.equal(r.calendarDays, 731);
  assert.ok(Number.isInteger(r.businessDays) && r.businessDays > 495 && r.businessDays < 510);
});

test("entradas inválidas geram erro com o campo, não um número", () => {
  const e = simulateRF({ principal: 0, term: { unit: "anos", n: 2 }, indexer: { type: "cdi_pct", pct: 1.1 }, market: { cdi: CDI }, tax: { regime: "regressivo" } });
  assert.equal(e.ok, false);
  const e2 = simulateRF({ principal: 100, term: { unit: "anos", n: 2 }, indexer: { type: "cdi_pct", pct: 110 }, market: { cdi: CDI }, tax: { regime: "regressivo" } });
  assert.equal(e2.ok, false);
});
