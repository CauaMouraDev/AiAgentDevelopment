import { test } from "node:test";
import assert from "node:assert/strict";
import { b3Time, benchmarkDi, liquidVertices, parseDi1, parseIfix } from "../lib/b3";

// Formato real das respostas de cotacao.b3.com.br (21/12/2026), recortado
const IFIX = { BizSts: { cd: "OK" }, Msg: { dtTm: "2026-12-21 11:38:47" }, Trad: [{ scty: { SctyQtn: { opngPric: 3469.14, minPric: 3469.14, maxPric: 3505.48, avrgPric: 3494.17, curPrc: 3503.91, prcFlcn: 1.01 }, mkt: { nm: "Indices" }, symb: "IFIX", desc: "IND FDO IMOB" }, ttlQty: 244725 }] };
const di = (symb: string, mat: string, cur: number | undefined, adj: number, oi: number, qty: number) => ({
  SctyQtn: { prvsDayAdjstmntPric: adj, curPrc: cur, minPric: cur, maxPric: cur },
  asset: { AsstSummry: { mtrtyCode: mat, opnCtrcts: oi, traddCtrctsQty: qty }, code: "DI1" }, mkt: { cd: "FUT" }, symb,
});
const DI = { BizSts: { cd: "OK" }, Msg: { dtTm: "2026-12-21 11:38:47" }, Scty: [
  di("DI1F28", "2028-01-03", 13.2, 13.25, 900000, 50000),
  di("DI1J27", "2027-04-01", 13.665, 13.678, 3345453, 78604),
  di("DI1F27", "2027-01-04", 14.1, 14.11, 2000000, 1000),
  di("DI1G27", "2027-02-01", undefined, 13.9, 50000, 0),
  di("DI1F35", "2035-01-02", 13.5, 13.48, 500, 2),
  di("DI1Z26", "2026-12-01", 14.9, 14.9, 10, 0),
] };

test("IFIX: lê valor, variação e horário de Brasília", () => {
  const q = parseIfix(IFIX)!;
  assert.equal(q.value, 3503.91);
  assert.equal(q.changePct, 1.01);
  assert.equal(q.time, "2026-12-21T11:38:47-03:00");
  assert.equal(parseIfix({ Msg: { dtTm: "2026-12-21 11:38:47" }, Trad: [] }), null);
  assert.equal(b3Time("lixo"), null);
});

test("DI1: ordena, descarta vencidos, usa ajuste quando não há negócio e escolhe a referência", () => {
  const c = parseDi1(DI, "2026-12-21")!;
  assert.deepEqual(c.contracts.map((x) => x.symb), ["DI1F27", "DI1G27", "DI1J27", "DI1F28", "DI1F35"]);
  const g = c.contracts.find((x) => x.symb === "DI1G27")!;
  assert.equal(g.traded, false);
  assert.equal(g.rate, 13.9);
  assert.ok(c.contracts[0].du > 0 && c.contracts[0].du < 15);
  // vértices líquidos: 3 primeiros + janeiros com mil contratos em aberto (F35 fica fora)
  assert.deepEqual(liquidVertices(c.contracts).map((x) => x.symb), ["DI1F27", "DI1G27", "DI1J27", "DI1F28"]);
  assert.equal(benchmarkDi(c.contracts)?.symb, "DI1F28");
});
