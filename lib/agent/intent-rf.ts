/**
 * Leitura determinística de perguntas de renda fixa ("Quanto rende R$ 10 mil num CDB de 110% do CDI por 2 anos?").
 * Quando a pergunta traz valor, produto, taxa e prazo sem ambiguidade, o cálculo NÃO passa pelo modelo de
 * linguagem: o servidor chama o núcleo (lib/rf-core) e o modelo só explica. Se faltar algo, devolve null e o
 * modelo segue pelo caminho normal (com a ferramenta tipada simular_renda_fixa).
 */
import type { RFIndexer, RFTax, RFTerm } from "../rf-core";

export type RFIntent = { principal: number; term: RFTerm; indexer: RFIndexer; product: string; tax: RFTax; taxNote: string | null };

/** "10 mil", "10k", "10.000,00", "R$ 10.000", "1,5 milhão" → número em reais. */
export function parseAmount(text: string): number | null {
  const t = text.replace(/\u00a0/g, " ");
  const re = /(?:r\$\s*)?(\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d+)?)\s*(mil\b|k\b|milh(?:ão|ao|ões|oes)\b|mi\b)?(?:\s*reais)?/gi;
  for (const m of t.matchAll(re)) {
    const raw = m[1], scale = (m[2] || "").toLowerCase();
    const hasCurrency = /r\$/i.test(m[0]) || /reais/i.test(m[0]) || scale;
    if (!hasCurrency) continue;
    // Não confundir o valor com a taxa ("110% do CDI") nem com o prazo ("2 anos")
    const after = t.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 3);
    if (/^\s*%/.test(after)) continue;
    let v: number;
    if (/^\d{1,3}([.\s]\d{3})+(,\d{1,2})?$/.test(raw)) v = Number(raw.replace(/[.\s]/g, "").replace(",", "."));
    else v = Number(raw.replace(",", "."));
    if (scale === "mil" || scale === "k") v *= 1e3;
    else if (scale.startsWith("milh") || scale === "mi") v *= 1e6;
    if (Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

const num = (s: string) => Number(s.replace(",", "."));

export function parseRFQuestion(text: string, opts: { lciTax?: number } = {}): RFIntent | null {
  const t = text.toLowerCase().replace(/\u00a0/g, " ");
  const prod = t.match(/\b(cdb|rdb|lci|lca|lc|lig)\b/);
  if (!prod) return null;
  const product = prod[1].toUpperCase();
  // Mais de um produto ou de uma taxa = comparação: fica com o caminho do modelo (comparar_renda_fixa)
  if ((t.match(/\b(cdb|rdb|lci|lca|lc|lig|tesouro|poupan[cç]a)\b/g) || []).length > 1) return null;

  let indexer: RFIndexer | null = null;
  const pctCdi = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*%\s*(?:do|de)\s*cdi/g)];
  const spread = t.match(/cdi\s*\+\s*(\d+(?:[.,]\d+)?)\s*(?:%|p\.?\s?p\.?|pontos?)/);
  const pre = t.match(/(?:prefixad[oa]|pr[eé])\D{0,12}(\d+(?:[.,]\d+)?)\s*%/);
  if (pctCdi.length > 1) return null;
  if (pctCdi.length === 1) indexer = { type: "cdi_pct", pct: num(pctCdi[0][1]) / 100 };
  else if (spread) indexer = { type: "cdi_spread", spread: num(spread[1]) / 100 };
  else if (pre) indexer = { type: "prefixado", rate: num(pre[1]) / 100 };
  if (!indexer) return null;

  const tm = t.match(/(\d+(?:[.,]\d+)?)\s*(anos?|mes(?:es)?|mês|dias?)\b/);
  if (!tm) return null;
  const n = num(tm[1]);
  const unit = tm[2].startsWith("ano") ? "anos" : tm[2].startsWith("dia") ? "dias" : "meses";
  if (!(n > 0)) return null;
  // Frações de mês/dia não têm data de calendário inequívoca
  if (unit !== "anos" && !Number.isInteger(n)) return null;

  const amountText = text.replace(/(\d+(?:[.,]\d+)?)\s*%/g, " ").replace(/(\d+(?:[.,]\d+)?)\s*(anos?|mes(?:es)?|mês|dias?)\b/gi, " ");
  const principal = parseAmount(amountText);
  if (!principal) return null;

  const exempt = ["LCI", "LCA", "LIG"].includes(product);
  const lciTax = opts.lciTax ?? 0;
  const tax: RFTax = !exempt ? { regime: "regressivo" } : lciTax > 0 ? { regime: "fixo", rate: lciTax } : { regime: "isento" };
  const taxNote = exempt
    ? lciTax > 0
      ? `${product} emitida ou integralizada a partir de 1º/01/2027: IR de 5% (Lei 15.588/2026).`
      : `${product} emitida e integralizada até 31/12/2026, isenta de IR para pessoa física; as emitidas ou integralizadas a partir de 1º/01/2027 pagam 5% (Lei 15.588/2026).`
    : null;
  return { principal, term: { unit, n } as RFTerm, indexer, product, tax, taxNote };
}
