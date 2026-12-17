/**
 * Leitura do extrato de posição da B3 (Excel e PDF) e importação sem duplicar.
 * Dados fictícios. Rodar: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeHoldings, rowsToHoldings, toIsoDate } from "../lib/wallet";
import { pdfSections, type PdfItem } from "../lib/pdf-tables";

const RF_HEAD = ["Produto", "Instituição", "Emissor", "Código", "Indexador", "Data de Emissão", "Vencimento", "Quantidade", "Valor Atualizado MTM", "Valor Atualizado CURVA"];
const INST = "XP INVESTIMENTOS CCTVM S/A";

test("data de célula do Excel (meia-noite UTC) não volta um dia no fuso do Brasil", () => {
  assert.equal(toIsoDate(new Date("2028-03-10T00:00:00Z")), "2028-03-10");
  assert.equal(toIsoDate("10/03/2028"), "2028-03-10");
});

test("renda fixa: debênture (DEB - ...) e título só com valor MTM", () => {
  const hs = rowsToHoldings([
    RF_HEAD,
    ["DEB - PETROBRAS", INST, "PETROBRAS", "PETR26", "IPCA", "15/09/2022", "15/09/2032", 3, 3306.33, 3331.2],
    ["CRA - EMPRESA X S.A.", INST, "SECURITIZADORA Y", "CRA0220001X", "IPCA", "15/04/2023", "15/04/2030", 2, 2160, "-"],
  ], "Renda Fixa");
  assert.equal(hs.length, 2);
  assert.equal(hs[0].kind, "debenture");
  assert.equal(hs[0].value, 3331.2); // CURVA tem preferência
  assert.equal(hs[1].kind, "cra");
  assert.equal(hs[1].value, 2160); // sem CURVA, usa MTM
});

test("PDF e Excel do mesmo extrato não duplicam (datas, tipo reclassificado e instituição cortada)", () => {
  const xlsx = rowsToHoldings([RF_HEAD, ["CDB - BANCO X S.A.", INST, "BANCO X S.A.", "CDB1", "DI", new Date("2025-03-10T00:00:00Z"), new Date("2028-03-10T00:00:00Z"), 10, "-", 10450.23]], "Renda Fixa");
  const pdf = rowsToHoldings([RF_HEAD, ["CDB - BANCO X S.A.", "XP INVESTIMENTOS", "BANCO X S.A.", "CDB1", "DI", "10/03/2025", "10/03/2028", "10", "-", "R$ 10.450,23"]], "Renda Fixa");
  const etfAsFii = { id: "a", kind: "fii" as const, name: "BOVA11", qty: 15, broker: INST };
  const etf = { id: "b", kind: "etf" as const, name: "BOVA11", qty: 16, broker: "XP" };
  const m = mergeHoldings(mergeHoldings([etfAsFii], xlsx).list, [...pdf, etf]);
  assert.equal(m.list.length, 2);
  assert.equal(m.list.find((h) => h.name === "BOVA11")?.qty, 16);
  // A mesma ação em duas corretoras continua separada
  const two = mergeHoldings([{ id: "c", kind: "acao", name: "PETR4", qty: 1, broker: INST }], [{ id: "d", kind: "acao", name: "PETR4", qty: 1, broker: "BTG PACTUAL CTVM S/A" }]);
  assert.equal(two.list.length, 2);
});

/** Monta trechos de texto como o pdf.js entrega: x, y (de baixo para cima), largura aproximada */
const items = (rows: Array<[number, Array<[number, string]>]>): PdfItem[] =>
  rows.flatMap(([y, cells]) => cells.map(([x, str]) => ({ str, x, y, w: str.length * 3.2, page: 1 })));

test("PDF com células centralizadas e nome quebrado em linhas", () => {
  // Produto em 2 linhas, centralizado: a 1ª linha fica acima dos números, a 2ª abaixo
  const its = items([
    [700, [[30, "Fundo de Investimento"]]],
    [686, [[30, "Produto"], [190, "Código de"], [260, "Quantidade"], [330, "Valor"]]],
    [678, [[190, "Negociação"], [330, "Atualizado"]]],
    [664, [[30, "HGLG11 - CSHG LOGÍSTICA"]]],
    [656, [[190, "HGLG11"], [260, "20"], [330, "3.178,00"]]],
    [648, [[30, "FUNDO DE INVESTIMENTO"]]],
    [634, [[30, "KNCR11 - KINEA RENDIMENTOS"]]],
    [626, [[190, "KNCR11"], [260, "40"], [330, "4.194,00"]]],
    [618, [[30, "IMOBILIÁRIOS FII"]]],
  ]);
  const [s] = pdfSections(its);
  assert.deepEqual(s.data[0], ["Produto", "Código de Negociação", "Quantidade", "Valor Atualizado"]);
  assert.equal(s.data.length, 3);
  assert.equal(s.data[1][0], "HGLG11 - CSHG LOGÍSTICA FUNDO DE INVESTIMENTO");
  assert.equal(s.data[2][0], "KNCR11 - KINEA RENDIMENTOS IMOBILIÁRIOS FII");
  const hs = rowsToHoldings(s.data, s.sheet);
  assert.deepEqual(hs.map((h) => [h.name, h.qty, h.kind]), [["HGLG11", 20, "fii"], ["KNCR11", 40, "fii"]]);
});

test("PDF: ano quebrado no nome do Tesouro e rodapé da página", () => {
  const its = items([
    [700, [[30, "Tesouro Direto"]]],
    [686, [[30, "Produto"], [150, "Vencimento"], [230, "Valor Aplicado"], [330, "Valor Atualizado"]]],
    [672, [[30, "Tesouro IPCA+"], [150, "15/05/2035"], [230, "2.500,00"], [330, "2.720,55"]]],
    [664, [[30, "2035"]]],
    [650, [[30, "Tesouro Selic 2029"], [150, "01/03/2029"], [230, "7.200,00"], [330, "7.488,10"]]],
    [40, [[30, "Página 1 de 1"]]],
  ]);
  const hs = pdfSections(its).flatMap((s) => rowsToHoldings(s.data, s.sheet));
  assert.deepEqual(hs.map((h) => [h.name, h.value, h.maturity]), [["Tesouro IPCA+ 2035", 2720.55, "2035-05-15"], ["Tesouro Selic 2029", 7488.1, "2029-03-01"]]);
});
