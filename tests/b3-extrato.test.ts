/**
 * Leitura do extrato de posição da B3 (Excel e PDF) e importação sem duplicar.
 * Dados fictícios. Rodar: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeHoldings, rowsToHoldings, toIsoDate, tradesToHoldings } from "../lib/wallet";
import { pdfMovements, pdfSections, type PdfItem, type PdfMark } from "../lib/pdf-tables";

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

// ───────────── Extrato de movimentação da B3 em PDF (dados fictícios, no leiaute do arquivo da B3) ─────────────

/** Uma tabela por dia: data, cabeçalho em 3 linhas e linhas com células quebradas, como o PDF da B3 */
function movPdf(days: Array<[string, Array<[string, string[], string[], string, string, string, string?]>]>) {
  const its: PdfItem[] = [], marks: PdfMark[] = [];
  let y = 780, page = 1;
  const put = (x: number, str: string, yy = y) => its.push({ str, x, y: yy, w: str.length * 4.4, page });
  put(36, "Extrato de Movimentação"); y -= 30; put(37, "FULANO DE TAL | CPF/CNPJ: 00000000000"); y -= 30;
  for (const [date, rows] of days) {
    if (y < 200) { put(29, "acesse investidor.B3.com.br", 17); put(557, `${page}/2`, 17); page++; y = 780; put(36, "Extrato de Movimentação"); y -= 30; }
    put(37, date); y -= 35;
    put(465, "Preço", y + 5); put(527, "Valor da", y + 5);
    put(37, "Movimentação"); put(138, "Produto"); put(289, "Instituição"); put(388, "Quantidade");
    put(459, "Unitário", y - 6); put(520, "Operação", y - 6); y -= 31;
    for (const [type, prod, inst, qty, price, value, dir] of rows) {
      const top = y;
      put(45, type.split("|")[0]); put(138, prod[0]); put(289, inst[0]);
      put(403, qty, y - 5); put(459, price, y - 5); put(520, value, y - 5);
      if (type.includes("|")) put(45, type.split("|")[1], y - 10);
      if (prod[1]) put(138, prod[1], y - 10);
      if (inst[1]) put(289, inst[1], y - 10);
      if (dir) marks.push({ x: 37, y: top - 4, w: 4.4, h: 4.4, page, color: dir === "C" ? "#008750" : "#cc4400" });
      y -= 36;
    }
    y -= 15;
  }
  return { its, marks };
}
const BTG = ["CORRETORA EXEMPLO", "S.A."], OUTRA = ["DISTRIBUIDORA FICTÍCIA DE", "TITULOS LTDA"];

test("PDF de movimentação: monta a carteira com todos os ativos, entradas e saídas pelas setas", () => {
  const { its, marks } = movPdf([
    ["14 de dezembro de 2026", [
      ["PAGAMENTO DE|JUROS", ["LCA - 25F0000001 - BANCO", "EXEMPLO S/A"], BTG, "100", "R$ 0,21", "R$ 21,00", "C"],
      ["VENCIMENTO", ["LCA - 25F0000001 - BANCO", "EXEMPLO S/A"], BTG, "100", "R$ 1,00", "R$ 100,00", "D"],
      ["Rendimento", ["MXRF11 - MAXI RENDA FDO INV IMOB", "- FII"], BTG, "30", "R$ 0,10", "R$ 3,00", "C"],
    ]],
    ["09 de dezembro de 2026", [
      ["TRANSFERÊNCIA|SEM FINANCEIRO", ["CDB - CDBTESTE01"], BTG, "300", "R$ 1,00", "R$ 300,00", "C"],
      ["TRANSFERÊNCIA|SEM FINANCEIRO", ["CDB - CDBTESTE01 -", "BANCO EMISSOR S.A."], OUTRA, "300", "R$ 1,00", "R$ 300,00", "D"],
    ]],
    ["08 de dezembro de 2026", [["Transferência -|Liquidação", ["VALE3 - VALE S.A."], BTG, "2", "R$ 55,00", "R$ 110,00", "D"]]],
    ["07 de dezembro de 2026", [["COMPRA /|VENDA", ["CDB - CDBTESTE01"], OUTRA, "300", "R$ 1,00", "R$ 300,00", "C"]]],
    ["04 de dezembro de 2026", [["Transferência -|Liquidação", ["VALE3 - VALE S.A."], BTG, "5", "R$ 54,00", "R$ 270,00", "C"]]],
    ["26 de novembro de 2026", [["Dividendo", ["TAEE11 - TRANSMISSORA ALIANCA DE", "ENERGIA ELETRICA S/A"], BTG, "6", "R$ 0,24", "R$ 1,44", "C"]]],
    ["23 de novembro de 2026", [["Juros Sobre Capital|Próprio", ["VALE3 - VALE S.A."], BTG, "10", "R$ 0,50", "R$ 5,00", "C"]]],
  ]);
  const mov = pdfMovements(its, marks)!;
  assert.equal(mov.data.length, 11); // cabeçalho + 10 movimentações
  assert.deepEqual(mov.data[2].slice(0, 4), ["Debito", "14/12/2026", "VENCIMENTO", "LCA - 25F0000001 - BANCO EXEMPLO S/A"]);
  // A posição dobra a página: a linha continua lida com o cabeçalho certo
  assert.ok(mov.data.some((r) => r[3] === "TAEE11 - TRANSMISSORA ALIANCA DE ENERGIA ELETRICA S/A" && r[5] === "6"));
  const hs = tradesToHoldings(mov.data);
  const by = Object.fromEntries(hs.map((h) => [h.name, h]));
  assert.deepEqual(Object.keys(by).sort(), ["CDB - CDBTESTE01", "MXRF11", "TAEE11", "VALE3"]); // a LCA venceu
  assert.equal(by.VALE3.qty, 13); // 10 no provento + 5 comprados − 2 vendidos
  assert.equal(by.VALE3.avgPrice, null); // parte foi comprada antes do período: preço médio desconhecido
  assert.equal(by.TAEE11.kind, "acao");
  assert.equal(by.MXRF11.kind, "fii");
  assert.equal(by["CDB - CDBTESTE01"].kind, "cdb");
  assert.equal(by["CDB - CDBTESTE01"].invested, 300);
  assert.equal(by["CDB - CDBTESTE01"].buyDate, "2026-12-07");
  assert.equal(by["CDB - CDBTESTE01"].issuer, "BANCO EMISSOR S.A.");
  assert.equal(by["CDB - CDBTESTE01"].broker, "CORRETORA EXEMPLO S.A."); // para onde foi transferido
  // Sem as setas (pdf.js sem a lista de operações), vencimento ainda tira o título e a transferência não muda o total
  const plain = tradesToHoldings(pdfMovements(its)!.data);
  assert.deepEqual(plain.map((h) => h.name).sort(), ["CDB - CDBTESTE01", "MXRF11", "TAEE11", "VALE3"]);
});

test("planilha de movimentação (mais nova primeiro): conta andando no tempo, com preço médio", () => {
  const hs = tradesToHoldings([
    ["Entrada/Saída", "Data", "Movimentação", "Produto", "Instituição", "Quantidade", "Preço unitário", "Valor da Operação"],
    ["Debito", "10/12/2026", "Transferência - Liquidação", "ITSA4 - ITAUSA S.A.", INST, 4, 10, 40],
    ["Credito", "05/12/2026", "Transferência - Liquidação", "ITSA4 - ITAUSA S.A.", INST, 10, 9, 90],
    ["Credito", "02/12/2026", "Transferência - Liquidação", "ITSA4 - ITAUSA S.A.", INST, 10, 11, 110],
  ]);
  assert.deepEqual(hs.map((h) => [h.name, h.qty, h.avgPrice]), [["ITSA4", 16, 10]]);
});
