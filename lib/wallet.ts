/**
 * Carteira anexada: tipos, leitura (planilha, CSV, frase), classificação, aderência ao perfil (Índice FYP)
 * e plano de reinvestimento da renda fixa. Funções puras: rodam no navegador, nada sai do aparelho
 * além dos códigos de negociação usados para buscar cotações e indicadores.
 * Conteúdo educacional: não é recomendação de investimento.
 */
import { CLASSES, assumptions, portfolioStats, type ClassKey, type ProfileId } from "./portfolio";
import { irRate } from "./tools";
import { cdiPctAnnual, cdiPctFor } from "./finance";
import { IR5, ir5Alcanca, ir5Rate } from "./ir-isentos";

const isoToday = (d: Date) => new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 10);

// ───────────────────────── Tipos ─────────────────────────

export type Kind =
  | "acao" | "fii" | "etf" | "bdr" | "tesouro" | "cdb" | "lci" | "lca" | "lc" | "debenture" | "cri" | "cra"
  | "poupanca" | "fundo" | "cripto" | "outro";
export type Indexer = "cdi" | "cdi+" | "ipca+" | "pre" | "selic";

export type Holding = {
  id: string;
  kind: Kind;
  name: string; // código de negociação (PETR4) ou nome do produto
  qty?: number | null;
  value?: number | null; // valor atual informado (R$)
  issuer?: string | null;
  indexer?: Indexer | null;
  rate?: number | null; // % do CDI (95), spread (CDI+2 → 2), juro real (IPCA+6 → 6) ou % a.a. (pré)
  maturity?: string | null; // ISO aaaa-mm-dd
  broker?: string | null;
  incentivada?: boolean; // debênture incentivada (isenta de IR para pessoa física)
  avgPrice?: number | null; // preço médio de compra (bolsa e cripto)
  buyDate?: string | null; // ISO aaaa-mm-dd: data da compra ou da aplicação
  invested?: number | null; // valor aplicado (renda fixa, fundos)
};

export const KINDS: Array<{ k: Kind; label: string; group: "rv" | "rf" | "outros" }> = [
  { k: "acao", label: "Ação", group: "rv" },
  { k: "fii", label: "Fundo imobiliário (FII)", group: "rv" },
  { k: "etf", label: "ETF", group: "rv" },
  { k: "bdr", label: "BDR", group: "rv" },
  { k: "tesouro", label: "Tesouro Direto", group: "rf" },
  { k: "cdb", label: "CDB", group: "rf" },
  { k: "lci", label: "LCI", group: "rf" },
  { k: "lca", label: "LCA", group: "rf" },
  { k: "lc", label: "LC", group: "rf" },
  { k: "debenture", label: "Debênture", group: "rf" },
  { k: "cri", label: "CRI", group: "rf" },
  { k: "cra", label: "CRA", group: "rf" },
  { k: "poupanca", label: "Poupança ou conta remunerada", group: "rf" },
  { k: "fundo", label: "Fundo de investimento", group: "outros" },
  { k: "cripto", label: "Criptoativo", group: "outros" },
  { k: "outro", label: "Outro", group: "outros" },
];
export const kindLabel = (k: Kind) => KINDS.find((x) => x.k === k)?.label ?? k;
export const isRV = (k: Kind) => k === "acao" || k === "fii" || k === "etf" || k === "bdr";
export const isRF = (k: Kind) => KINDS.find((x) => x.k === k)?.group === "rf";
/** Produtos bancários cobertos pelo FGC (até R$ 250 mil por CPF por instituição). */
export const FGC_KINDS: Kind[] = ["cdb", "lci", "lca", "lc"];
/** Tipos que eram isentos de IR para pessoa física (LCI/LCA/CRI/CRA emitidas a partir de 2027 pagam 5%). */
const exemptKind = (h: Pick<Holding, "kind" | "incentivada">) => ["lci", "lca", "cri", "cra", "poupanca"].includes(h.kind) || (h.kind === "debenture" && !!h.incentivada);
/**
 * Alíquota fixa de IR da posição, ou null quando segue a tabela regressiva.
 * Lei 15.588/2026: LCI, LCA, CRI e CRA emitidas a partir de 1º/01/2027 pagam 5%. A data da aplicação faz as vezes
 * da data de emissão (compra no secundário de um título antigo segue isenta, mas a carteira não sabe a emissão).
 */
export function fixedTaxRate(h: Pick<Holding, "kind" | "incentivada"> & { buyDate?: string | null }, today = new Date()): number | null {
  if (!exemptKind(h)) return null;
  return ir5Alcanca(h.kind) ? ir5Rate(h.buyDate, today) : 0;
}
/** Isento de IR para pessoa física (já considera a Lei 15.588/2026). */
export const taxFree = (h: Holding) => fixedTaxRate(h) === 0;

export const INDEXERS: Array<[Indexer, string]> = [["cdi", "% do CDI"], ["cdi+", "CDI + %"], ["ipca+", "IPCA + %"], ["pre", "Prefixado % a.a."], ["selic", "Selic"]];

/** Rótulo curto da taxa: "95% do CDI", "IPCA + 6,2%", "13,1% a.a." */
export function rateLabel(h: Pick<Holding, "indexer" | "rate">) {
  const r = h.rate != null ? String(+h.rate.toFixed(2)).replace(".", ",") : "?";
  if (h.rate == null && h.indexer && h.indexer !== "selic") return `${h.indexer === "cdi" ? "% do CDI" : h.indexer === "cdi+" ? "CDI +" : h.indexer === "ipca+" ? "IPCA +" : "Prefixado"} · taxa não informada`;
  switch (h.indexer) {
    case "cdi": return `${r}% do CDI`;
    case "cdi+": return `CDI + ${r}%`;
    case "ipca+": return `IPCA + ${r}%`;
    case "pre": return `${r}% a.a.`;
    case "selic": return h.rate ? `Selic + ${r}%` : "Selic";
    default: return "taxa não informada";
  }
}

// ───────────────────────── Classificação ─────────────────────────

const ETF_CLASS: Record<string, ClassKey> = {
  IVVB11: "intl", SPXI11: "intl", NASD11: "intl", WRLD11: "intl", ACWI11: "intl", EURP11: "intl", XINA11: "intl", ASIA11: "intl", BBSD11: "acoes",
  USAL11: "intl", SPXB11: "intl", GOLD11: "intl", TECK11: "intl", JOGO11: "intl", ESGB11: "intl", NDIV11: "acoes",
  HASH11: "cripto", QBTC11: "cripto", QETH11: "cripto", BITH11: "cripto", ETHE11: "cripto", DEFI11: "cripto", WEB311: "cripto", SOLH11: "cripto", BITI11: "cripto",
  IMAB11: "rf", IMBB11: "rf", B5P211: "rf", IB5M11: "rf", IRFM11: "rf", FIXA11: "rf", NTNS11: "rf", B5MB11: "rf", IDKA11: "rf",
  LFTS11: "pos", LFTB11: "pos", CDII11: "pos",
};

/** Classe da carteira-modelo em que o ativo entra. */
export function classOf(h: Holding): ClassKey {
  switch (h.kind) {
    case "acao": return "acoes";
    case "fii": return "fiis";
    case "bdr": return "intl";
    case "cripto": return "cripto";
    case "etf": return ETF_CLASS[h.name.toUpperCase()] ?? "acoes";
    case "tesouro": return /selic/i.test(h.name) || h.indexer === "selic" ? "pos" : "rf";
    case "poupanca": case "fundo": case "outro": return h.indexer === "ipca+" || h.indexer === "pre" ? "rf" : "pos";
    default: return h.indexer === "ipca+" || h.indexer === "pre" ? "rf" : "pos";
  }
}

/** Palpite pelo código; o servidor confirma depois (ação, FII, ETF ou BDR). */
export function guessKind(ticker: string): Kind | null {
  const t = ticker.toUpperCase();
  if (ETF_CLASS[t]) return "etf";
  if (/^[A-Z]{4}(3[2-5]|39)$/.test(t)) return "bdr";
  if (/^[A-Z]{4}(3|4|5|6|7|8)$/.test(t)) return "acao";
  if (/^[A-Z]{4}11B?$/.test(t)) return "fii"; // pode ser unit ou ETF: o servidor corrige
  return null;
}

export const uid = () => Math.random().toString(36).slice(2, 10);

// ───────────────────────── Leitura de números e datas ─────────────────────────

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function brNum(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  let s = v.replace(/r\$|\s|%/gi, "").trim();
  if (!s || s === "-" || s === "–") return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function toIsoDate(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // Células de data do Excel chegam como meia-noite UTC (read-excel-file): no fuso do Brasil, a leitura em hora
    // local voltaria um dia (10/03 virava 09/03) e o mesmo título lido do PDF parecia outro
    if (v.getUTCHours() === 0 && v.getUTCMinutes() === 0 && v.getUTCSeconds() === 0) return v.toISOString().slice(0, 10);
    return iso(v);
  }
  if (typeof v === "number" && v > 20000 && v < 80000) return iso(new Date(Math.round((v - 25569) * 86400000) + 43200000)); // série do Excel
  if (typeof v !== "string") return null;
  const s = v.trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return iso(new Date(y, +m[2] - 1, +m[1])); }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

export const daysUntil = (isoDate: string, today = new Date()) => {
  const [y, m, d] = isoDate.split("-").map(Number);
  const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - t0) / 86400000);
};

function indexerFrom(text: string): Indexer | null {
  const t = strip(text);
  if (!t) return null;
  if (/selic/.test(t)) return "selic";
  if (/ipca|inflac|ima-?b|ntn-?b|renda\+|educa\+/.test(t)) return "ipca+";
  if (/cdi\s*\+|di\s*\+|cdi mais/.test(t)) return "cdi+";
  if (/\bcdi\b|\bdi\b|pos|p[oó]s-?fixad/.test(t)) return "cdi";
  if (/pre|prefix|ltn|ntn-?f/.test(t)) return "pre";
  return null;
}

function kindFromProduct(text: string): Kind | null {
  const t = strip(text);
  if (/tesouro|ltn|lft|ntn/.test(t)) return "tesouro";
  if (/\blci\b/.test(t)) return "lci";
  if (/\blca\b/.test(t)) return "lca";
  if (/\bcdb\b|\brdb\b/.test(t)) return "cdb";
  if (/\blc\b|letra de cambio/.test(t)) return "lc";
  if (/\bcri\b/.test(t)) return "cri";
  if (/\bcra\b/.test(t)) return "cra";
  if (/debenture|^deb\b|\bdeb\s*-/.test(t)) return "debenture";
  if (/poupanca|conta remunerada/.test(t)) return "poupanca";
  if (/bitcoin|btc|ethereum|\beth\b|cripto|solana/.test(t)) return "cripto";
  if (/\bbdr\b/.test(t)) return "bdr";
  if (/\betf\b/.test(t)) return "etf";
  if (/\bfii\b|imobiliari|fiagro|fi-?agro|fi-?infra|infraestrutura/.test(t)) return "fii";
  if (/\bacao|\bacoes|\bunit/.test(t)) return "acao";
  if (/fundo/.test(t)) return "fundo";
  return null;
}

const TICKER = /\b([A-Z]{4}(?:3|4|5|6|7|8|11|11B|3[2-5]|39))\b/;

// ───────────────────────── Planilhas e CSV ─────────────────────────

type Col = "ticker" | "product" | "qty" | "value" | "price" | "avgPrice" | "maturity" | "indexer" | "rate" | "issuer" | "broker" | "kind" | "buyDate" | "invested";
const HEADERS: Array<[Col, RegExp]> = [
  ["ticker", /^(codigo de negociacao|ticker|tickers|papel|papeis|ativo|ativos|codigo|codigo do ativo|simbolo|acao|fii|ticker codigo)$/],
  ["product", /^(produto|nome|nome do ativo|descricao|titulo|investimento|empresa|fundo)$/],
  ["qty", /^(quantidade|qtd|qtde|quant|quantidade disponivel|quantidade total|cotas|qtd de cotas|quantidade de cotas|n de cotas|numero de cotas|n de acoes|unidades)$/],
  ["value", /^(valor atualizado curva|valor atualizado mtm|valor liquido|valor atualizado|valor bruto|saldo|saldo bruto|saldo atual|valor|valor atual|valor total|total|posicao|posicao atual|valor de mercado|patrimonio)$/],
  ["avgPrice", /^(preco medio|pm|preco medio de compra|custo medio|preco de compra|valor medio)$/],
  ["price", /^(preco de fechamento|preco atual|cotacao|cotacao atual|preco|ultimo preco|preco de mercado)$/],
  ["maturity", /^(vencimento|data de vencimento|data vencimento)$/],
  ["indexer", /^(indexador|indice|tipo de taxa)$/],
  ["rate", /^(taxa|rentabilidade|taxa contratada|taxa de compra|remuneracao)$/],
  ["issuer", /^(emissor|instituicao emissora|banco emissor)$/],
  ["broker", /^(instituicao|corretora|custodiante|banco)$/],
  ["kind", /^(tipo|classe|categoria|tipo de ativo|tipo de investimento)$/],
  ["buyDate", /^(data de emissao|data de aplicacao|data da aplicacao|data de compra|data da compra)$/],
  ["invested", /^(valor aplicado|valor investido|valor da aplicacao)$/],
];
/** Prioridade quando duas colunas casam com o mesmo campo (ex.: várias de "valor") */
// Bruto antes de líquido: o site calcula o IR por conta própria e não pode descontá-lo duas vezes
const VALUE_ORDER = ["valor atualizado curva", "valor atualizado", "valor bruto", "valor liquido", "saldo bruto", "saldo", "valor atual", "valor", "total", "posicao", "valor de mercado", "valor atualizado mtm"];

function sheetKind(name: string): Kind | null {
  const t = strip(name);
  if (/\bacoes\b|\bacao\b/.test(t)) return "acao";
  if (/bdr/.test(t)) return "bdr";
  if (/etf/.test(t)) return "etf";
  if (/fundo de investimento|fii|imobili/.test(t)) return "fii";
  if (/tesouro/.test(t)) return "tesouro";
  return null;
}

/** Converte linhas de uma planilha (primeira linha útil = cabeçalho) em posições. */
/** Célula de cabeçalho reconhecida (Produto, Quantidade, Valor atualizado...). */
/** Cabeçalho normalizado: sem acento, pontuação, "(R$)" ou "%" ("Qtd." → "qtd", "Preço Médio (R$)" → "preco medio"). */
const headKey = (c: string) => strip(c).replace(/\(.*?\)|r\$|%/g, " ").replace(/[.:;/º°#*_-]+/g, " ").replace(/\s+/g, " ").trim();
export const isHeaderCell = (c: string) => HEADERS.some(([, re]) => re.test(headKey(c)));

/** Linha de cabeçalho: ao menos duas células reconhecidas (Produto, Quantidade, Valor...). */
export const isHeaderRow = (r: unknown[]) => r.filter((c) => typeof c === "string" && isHeaderCell(c)).length >= 2;

/** Abas do extrato da B3 que não são posição própria (empréstimo de ações, proventos, movimentações). */
export const skipSheet = (name: string) => /emprestimo|provento|negociac|movimentac|reembolso|subscric|oferta/.test(strip(name));

export function rowsToHoldings(rows: unknown[][], sheetName = ""): Holding[] {
  if (skipSheet(sheetName)) return [];
  const hi = rows.findIndex(isHeaderRow);
  if (hi < 0) return tickerRows(rows);
  const head = rows[hi].map((c) => (typeof c === "string" ? headKey(c) : ""));
  // Extrato de negociação ou movimentação (cada linha é uma operação, não uma posição): lido por tradesToHoldings
  if (head.includes("tipo de movimentacao") || head.includes("entrada saida")) return [];
  const map: Partial<Record<Col, number>> = {};
  const valueCols: number[] = [];
  head.forEach((h, i) => {
    const col = HEADERS.find(([, re]) => re.test(h))?.[0];
    if (!col) return;
    if (col === "value") { valueCols.push(i); return; }
    if (map[col] === undefined) map[col] = i;
  });
  // Ordem de preferência; sem posição na lista, vai para o fim
  const rank = (h: string) => { const k = VALUE_ORDER.indexOf(h); return k < 0 ? VALUE_ORDER.length : k; };
  valueCols.sort((a, b) => rank(head[a]) - rank(head[b]));
  if (valueCols.length) map.value = valueCols[0];
  const hint = sheetKind(sheetName);
  const out: Holding[] = [];
  for (const r of rows.slice(hi + 1)) {
    const get = (c: Col) => (map[c] !== undefined ? r[map[c]!] : undefined);
    const txt = (c: Col) => { const v = get(c); return v == null ? "" : String(v).trim(); };
    const product = txt("product"), tickerRaw = txt("ticker"), tickerCell = tickerRaw.toUpperCase();
    if (!product && !tickerCell) continue;
    if (/^total/i.test(product) || /^total/i.test(tickerCell)) continue;
    const ticker = (tickerCell.match(TICKER) ?? product.toUpperCase().match(TICKER))?.[1] ?? null;
    // O nome do produto diz mais que a aba: "SNAG11 - SUNO AGRO FIAGRO" é fundo mesmo listado na aba de ações
    const fromProduct = kindFromProduct(product);
    // Coluna "Tipo" do extrato da B3: ON, PN, UNT = ação (units também são ações)
    const shareType = /^(on|pn|pn[a-f]|unt|unit|units)$/i.test(txt("kind")) ? "acao" as Kind : null;
    let kind: Kind | null = kindFromProduct(txt("kind")) ?? shareType ?? (fromProduct && ["fii", "etf", "bdr"].includes(fromProduct) ? fromProduct : null)
      ?? (hint && hint !== "tesouro" && ticker ? hint : null) ?? (hint === "tesouro" ? "tesouro" : null)
      ?? fromProduct ?? (ticker ? guessKind(ticker) : null);
    if (!kind) kind = ticker ? "acao" : "outro";
    const qty = brNum(get("qty"));
    // Primeira coluna de valor preenchida: o extrato da B3 traz "-" na CURVA de alguns títulos que só têm MTM
    let value = valueCols.map((i) => brNum(r[i])).find((v) => v != null && v > 0) ?? brNum(get("value"));
    const price = brNum(get("price"));
    if (value == null && qty != null && price != null) value = qty * price;
    const rateCell = txt("rate");
    const indexer = indexerFrom(txt("indexer")) ?? indexerFrom(rateCell) ?? (kind === "tesouro" ? indexerFrom(product) : null);
    const rate = rateCell ? brNum(rateCell.replace(/.*?(\d+[.,]?\d*)\s*%?.*/, "$1")) : null;
    const name = isRV(kind) && ticker ? ticker : (kind === "tesouro" ? product.replace(/\s+-\s+.*$/, "") : product) || tickerRaw;
    const issuer = txt("issuer") || (isRF(kind) && kind !== "tesouro" ? (product.split(/\s+-\s+/)[1] ?? "").trim() || null : null);
    out.push({
      id: uid(), kind, name, qty: isRV(kind) ? qty : null, value: value != null && value > 0 ? value : isRV(kind) ? null : value,
      issuer: issuer || null, indexer, rate: rate != null && rate > 0 ? rate : null,
      avgPrice: isRV(kind) ? (() => { const v = brNum(get("avgPrice")); return v != null && v > 0 ? v : null; })() : null,
      maturity: toIsoDate(get("maturity")), broker: txt("broker") || null,
      buyDate: isRF(kind) ? toIsoDate(get("buyDate")) : null,
      invested: (() => { const v = brNum(get("invested")); return v != null && v > 0 ? v : null; })(),
    });
  }
  return out.filter((h) => (isRV(h.kind) ? (h.qty ?? 0) > 0 || (h.value ?? 0) > 0 : (h.value ?? 0) > 0));
}

/**
 * Planilha sem cabeçalho reconhecível: uma linha por ativo com o código (PETR4, SNAG11) e,
 * em seguida, a quantidade (primeiro número inteiro da linha depois do código).
 */
function tickerRows(rows: unknown[][]): Holding[] {
  const out: Holding[] = [];
  for (const r of rows) {
    const i = r.findIndex((c) => typeof c === "string" && new RegExp(`^${TICKER.source}$`).test(c.trim().toUpperCase()));
    if (i < 0) continue;
    const ticker = String(r[i]).trim().toUpperCase();
    const nums = r.slice(i + 1).map(brNum).filter((n): n is number => n != null && n > 0);
    const qty = nums.find((n) => Number.isInteger(n));
    if (!qty) continue;
    const kind = guessKind(ticker) ?? "acao";
    out.push({ id: uid(), kind, name: ticker, qty, value: null, avgPrice: null, issuer: null, indexer: null, rate: null, maturity: null, broker: null, buyDate: null, invested: null });
  }
  return out;
}

/** CSV/TSV com ; , ou tab, aspas opcionais. */
export function parseCsv(text: string): unknown[][] {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const delim = [";", "\t", ","].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

export const CSV_TEMPLATE = [
  "tipo;ativo;quantidade;valor;emissor;indexador;taxa;vencimento",
  "acao;PETR4;100;;;;;",
  "fii;HGLG11;20;;;;;",
  "lci;LCI Banco X;;15000;Banco X;CDI;95;15/01/2027",
  "tesouro;Tesouro IPCA+ 2035;;8000;;IPCA;6,5;15/05/2035",
  "cripto;Bitcoin;;2000;;;;",
].join("\n");

// ───────────────────────── Frases ─────────────────────────

const WORD_NUM: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, quinze: 15, vinte: 20, trinta: 30, sessenta: 60, noventa: 90 };
const MONTHS = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function moneyIn(t: string): number | null {
  const m = t.match(/r\$\s*([\d.,]+)\s*(mil|mi\b|milh\w*)?/) ?? t.match(/([\d.,]+)\s*(mil|mi\b|milh\w*)\s*(reais)?/) ?? t.match(/([\d.,]+)\s*reais/);
  if (!m) return null;
  const n = brNum(m[1]);
  if (n == null) return null;
  return n * (m[2]?.startsWith("mi") && m[2] !== "mil" ? 1e6 : m[2] === "mil" ? 1e3 : 1);
}

function maturityIn(t: string, today: Date): string | null {
  let m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) return toIsoDate(m[0]);
  m = t.match(/(?:venc\w*|resgat\w*|liquid\w*|daqui|em)\s+(?:em\s+|daqui a\s+|a\s+)?(\d+|[a-z]+)\s+(dias?|semanas?|mes(?:es)?|anos?)/);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? +m[1] : WORD_NUM[m[1]];
    if (n) {
      const d = new Date(today);
      if (m[2].startsWith("dia")) d.setDate(d.getDate() + n);
      else if (m[2].startsWith("semana")) d.setDate(d.getDate() + 7 * n);
      else if (m[2].startsWith("mes")) d.setMonth(d.getMonth() + n);
      else d.setFullYear(d.getFullYear() + n);
      return iso(d);
    }
  }
  m = t.match(/venc\w*\s+(?:em\s+)?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de)?\s+(\d{4})/);
  if (m) return iso(new Date(+m[2], MONTHS.indexOf(m[1]), 15));
  m = t.match(/venc\w*\s+(?:em\s+)?(20\d{2})\b/);
  if (m) return `${m[1]}-12-31`;
  return null;
}

/**
 * Entende frases como "Tenho um LCI de 95% do CDI que vence em 30 dias, R$ 20 mil no Banco X"
 * ou "100 PETR4, 30 HGLG11". Cada linha ou trecho separado por ";" vira uma posição.
 */
export function parseSentence(text: string, today = new Date()): Holding[] {
  const out: Holding[] = [];
  for (const part of text.split(/\n|;/).map((s) => s.trim()).filter(Boolean)) {
    const raw = part, t = strip(part);
    // Renda variável: "100 PETR4", "PETR4 100", "100 cotas de HGLG11"
    const rv = [...raw.matchAll(/(\d[\d.]*)\s*(?:a[cç][oõ]es|cotas|unidades|pap[eé]is|x)?\s*(?:de|do|da)?\s*\b([A-Za-z]{4}\d{1,2}B?)\b|\b([A-Za-z]{4}\d{1,2}B?)\b\s*[:=x-]?\s*(\d[\d.]*)/g)];
    const product = kindFromProduct(t);
    if (rv.length && (!product || isRV(product))) {
      for (const m of rv) {
        const tk = (m[2] ?? m[3]).toUpperCase(), q = brNum(m[1] ?? m[4]);
        const k = guessKind(tk);
        if (!k || !q) continue;
        out.push({ id: uid(), kind: product && isRV(product) && product !== "fii" ? product : k, name: tk, qty: q });
      }
      continue;
    }
    if (!product) continue;
    const h: Holding = { id: uid(), kind: product, name: "", value: moneyIn(t), maturity: maturityIn(t, today) };
    let m = t.match(/(\d+[.,]?\d*)\s*%\s*(?:do|de|da)?\s*(?:cdi|di)\b/);
    if (m) { h.indexer = "cdi"; h.rate = brNum(m[1]); }
    if (!m && (m = t.match(/(?:cdi|di)\s*\+\s*(\d{1,2}(?:[.,]\d+)?)(?!\d)/))) { h.indexer = "cdi+"; h.rate = brNum(m[1]); }
    if (!h.indexer && (m = t.match(/ipca\s*\+\s*(\d{1,2}(?:[.,]\d+)?)(?!\d)/))) { h.indexer = "ipca+"; h.rate = brNum(m[1]); }
    if (!h.indexer && (m = t.match(/(\d+[.,]?\d*)\s*%\s*(?:a\.?\s?a\.?|ao ano)?\s*(?:pre|prefixad)/) ?? t.match(/(?:pre|prefixad\w*)\s*(?:de\s*)?(\d+[.,]?\d*)\s*%/))) { h.indexer = "pre"; h.rate = brNum(m[1]); }
    if (!h.indexer && /selic/.test(t)) h.indexer = "selic";
    if (!h.indexer && product === "tesouro") h.indexer = indexerFrom(t);
    if (!h.indexer && product === "poupanca") h.indexer = "selic";
    const bank = raw.match(/\b(?:no|do|da|na|pelo|pela|emitid[oa] pel[oa])\s+((?:banco\s+)?[A-ZÀ-Ú][\wÀ-ú&]+(?:\s+(?:do|da|de|dos)\s+[A-ZÀ-Ú][\wÀ-ú&]+|\s+[A-ZÀ-Ú][\wÀ-ú&]+)?)/);
    if (bank && !/^(CDI|IPCA|DI|Tesouro|Selic)\b/i.test(bank[1])) h.issuer = bank[1];
    const tesouro = raw.match(/tesouro\s+(selic|prefixado|ipca\+?|renda\+|educa\+)(\s+com juros semestrais)?\s*(\d{4})?/i);
    if (tesouro) {
      const kindT = tesouro[1].toLowerCase().replace("+", "");
      const nice = kindT === "ipca" ? "IPCA+" : kindT === "selic" ? "Selic" : kindT === "prefixado" ? "Prefixado" : tesouro[1][0].toUpperCase() + tesouro[1].slice(1).toLowerCase();
      h.name = `Tesouro ${nice}${tesouro[2] ? " com Juros Semestrais" : ""}${tesouro[3] ? ` ${tesouro[3]}` : ""}`;
      if (tesouro[3] && !h.maturity) h.maturity = `${tesouro[3]}-${kindT === "selic" ? "03-01" : kindT === "ipca" ? (tesouro[2] ? "08-15" : "05-15") : "01-01"}`;
    } else h.name = `${kindLabel(product)}${h.issuer ? ` ${h.issuer}` : ""}`;
    out.push(h);
  }
  return out;
}

// ───────────────────────── Avaliação: alocação × perfil (Índice FYP) ─────────────────────────

export type Valued = Holding & { cls: ClassKey; v: number };
export type Quality = "fortes" | "mistos" | "fracos";

export type FitComponent = { id: string; label: string; score: number; weight: number; detail: string };
export type ClassRow = { key: ClassKey; label: string; color: string; actual: number; target: number; diff: number; band: number; out: boolean; amount: number };

/** Limite de crédito privado sem FGC (debêntures, CRI, CRA) por perfil, em % da carteira */
const CREDIT_CAP: Record<ProfileId, number> = { conservador: 10, "cons-mod": 15, moderado: 20, "mod-arr": 25, arrojado: 30 };
const FGC_LIMIT = 250_000;

const lerp = (x: number, x0: number, x1: number) => Math.max(0, Math.min(100, ((x - x0) / (x1 - x0)) * 100));

export function fitReport(items: Valued[], target: Record<ClassKey, number>, profile: ProfileId, cdi: number, ipca: number, quality: Record<string, Quality> = {}) {
  const total = items.reduce((s, h) => s + h.v, 0);
  if (total <= 0) return null;
  const w = Object.fromEntries(CLASSES.map((c) => [c.key, 0])) as Record<ClassKey, number>;
  for (const h of items) w[h.cls] += (h.v / total) * 100;

  // 1. Aderência: desvio total (metade da soma dos desvios absolutos) e bandas 5/25
  const rows: ClassRow[] = CLASSES.map((c) => {
    const actual = w[c.key], t = target[c.key], diff = actual - t;
    const band = Math.max(5, t * 0.25);
    return { key: c.key, label: c.label, color: c.color, actual, target: t, diff, band, out: Math.abs(diff) > band, amount: (t / 100) * total - (actual / 100) * total };
  });
  const td = rows.reduce((s, r) => s + Math.abs(r.diff), 0) / 2;
  const outN = rows.filter((r) => r.out).length;
  const sAlloc = Math.max(0, 100 - td * 2.2 - outN * 4);

  // 2. Risco: volatilidade estimada da carteira × a do perfil
  const actualStats = portfolioStats(w, cdi, ipca), targetStats = portfolioStats(target, cdi, ipca);
  const vr = actualStats.vol / Math.max(0.1, targetStats.vol);
  const sRisk = Math.max(0, 100 - Math.abs(Math.log(vr)) * 140);

  // 3. Concentração: maior posição de risco e número efetivo de ativos (inverso do HHI)
  const risky = items.filter((h) => ["acoes", "fiis", "intl", "cripto"].includes(h.cls));
  const riskyTotal = risky.reduce((s, h) => s + h.v, 0);
  const maxPos = risky.length ? Math.max(...risky.map((h) => h.v / total)) * 100 : 0;
  const biggest = risky.length ? risky.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  const hhi = riskyTotal > 0 ? risky.reduce((s, h) => s + (h.v / riskyTotal) ** 2, 0) : 0;
  const nEff = hhi > 0 ? 1 / hhi : 0;
  const sConc = risky.length ? (100 - lerp(maxPos, 10, 30)) * 0.5 + lerp(nEff, 2, 10) * 0.5 : 100;

  // 4. Crédito: FGC por emissor e crédito privado sem garantia
  const byIssuer = new Map<string, number>();
  // Sem emissor informado não dá para saber se é a mesma instituição: fica de fora da conta do limite
  let noIssuer = 0;
  for (const h of items) if (FGC_KINDS.includes(h.kind)) {
    const k = (h.issuer ?? "").trim();
    if (!k) { noIssuer += h.v; continue; }
    byIssuer.set(k, (byIssuer.get(k) ?? 0) + h.v);
  }
  const fgc = [...byIssuer].map(([issuer, v]) => ({ issuer, total: v, over: Math.max(0, v - FGC_LIMIT) })).sort((a, b) => b.total - a.total);
  const overFgc = fgc.reduce((s, x) => s + x.over, 0);
  const credit = items.filter((h) => ["debenture", "cri", "cra"].includes(h.kind)).reduce((s, h) => s + h.v, 0) / total * 100;
  const sCredit = Math.max(0, 100 - (overFgc / total) * 300 - Math.max(0, credit - CREDIT_CAP[profile]) * 4);

  // 5. Qualidade dos ativos de bolsa (análise fundamentalista)
  const rated = items.filter((h) => quality[h.name]);
  const ratedV = rated.reduce((s, h) => s + h.v, 0);
  const sQual = ratedV > 0 ? rated.reduce((s, h) => s + h.v * (quality[h.name] === "fortes" ? 100 : quality[h.name] === "mistos" ? 60 : 15), 0) / ratedV : null;

  const comps: FitComponent[] = [
    { id: "alloc", label: "Alocação × perfil", score: sAlloc, weight: 35, detail: `Desvio total de ${td.toFixed(1).replace(".", ",")} p.p. da carteira-modelo; ${outN ? `${outN} classe${outN > 1 ? "s" : ""} fora da banda de rebalanceamento` : "todas as classes dentro da banda"}` },
    { id: "risk", label: "Risco estimado", score: sRisk, weight: 20, detail: `Volatilidade estimada de ${actualStats.vol.toFixed(1).replace(".", ",")}% a.a. contra ${targetStats.vol.toFixed(1).replace(".", ",")}% do perfil` },
    { id: "conc", label: "Concentração", score: sConc, weight: 15, detail: risky.length ? `Maior posição de risco: ${biggest?.name} com ${maxPos.toFixed(1).replace(".", ",")}% da carteira; equivale a ${nEff.toFixed(1).replace(".", ",")} ativos de mesmo peso` : "Sem ativos de risco" },
    { id: "credit", label: "Risco de crédito", score: sCredit, weight: 10, detail: `${overFgc > 0 ? `${brl(overFgc)} acima da garantia do FGC` : noIssuer > FGC_LIMIT ? "Emissor não informado em parte da renda fixa com FGC" : "Tudo dentro da garantia do FGC"} · crédito privado sem FGC: ${credit.toFixed(1).replace(".", ",")}% (limite do perfil ${CREDIT_CAP[profile]}%)` },
    ...(sQual !== null ? [{ id: "qual", label: "Qualidade das ações e FIIs", score: sQual, weight: 20, detail: `Média ponderada pelo valor: fundamentos fortes = 100, mistos = 60, fracos = 15 (${rated.length} ativo${rated.length > 1 ? "s" : ""} analisado${rated.length > 1 ? "s" : ""})` }] : []),
  ];
  const wsum = comps.reduce((s, c) => s + c.weight, 0);
  const score = comps.reduce((s, c) => s + c.score * c.weight, 0) / wsum;
  return {
    total, weights: w, rows, comps, score, td, outN, fgc, overFgc, noIssuer, credit, maxPos, nEff,
    stats: { vol: actualStats.vol, ret: actualStats.ret, volT: targetStats.vol, retT: targetStats.ret },
    assumptions: assumptions(cdi, ipca),
  };
}

export const fitZone = (s: number) => (s >= 85 ? "Alinhada ao perfil" : s >= 70 ? "Ajustes finos" : s >= 50 ? "Precisa de rebalanceamento" : "Desalinhada do perfil");

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

// ───────────────────────── Renda fixa: vencimentos e reinvestimento ─────────────────────────

export type TesouroLite = { name: string; indexer: "Selic" | "Prefixado" | "IPCA+" | "IGP-M+"; maturity: string; buyRate: number; semiannualCoupons: boolean };

/** Rendimento líquido anual equivalente de uma posição de renda fixa num horizonte (dias). */
export function netAnnual(h: Pick<Holding, "indexer" | "rate" | "kind" | "incentivada"> & { buyDate?: string | null }, days: number, cdi: number, ipca: number) {
  const r = (h.rate ?? 0) / 100;
  let gross: number;
  if (h.kind === "poupanca") gross = cdi > 0.085 ? Math.pow(1.005, 12) - 1 : cdi * 0.7; // regra da poupança (Selic > 8,5%: 0,5% a.m. + TR; TR não incluída)
  else switch (h.indexer) {
    case "cdi": gross = cdiPctAnnual(cdi, r); break;
    case "cdi+": gross = (1 + cdi) * (1 + r) - 1; break;
    case "ipca+": gross = (1 + ipca) * (1 + r) - 1; break;
    case "pre": gross = r; break;
    case "selic": gross = cdi + 0.001 + r; break;
    default: return NaN;
  }
  const fixed = fixedTaxRate(h);
  return gross * (1 - (fixed ?? irRate(days)));
}

export type Option = { id: string; title: string; where: string; rateText: string; gross: number; net: number; note: string; line: boolean };

/**
 * Opções reais de reinvestimento para um horizonte: Tesouro Direto (taxas do dia) e alvos mínimos
 * para CDB/LCI/LCA na mesma linha do título que vence.
 */
export function reinvestOptions(h: Holding, horizonDays: number, tesouro: TesouroLite[], cdi: number, ipca: number, today = new Date()): Option[] {
  const years = horizonDays / 365;
  const target = new Date(today.getTime() + horizonDays * 86400000);
  const custody = 0.002; // taxa da B3 no Tesouro Direto (0,20% a.a.; Tesouro Selic isento até R$ 10 mil)
  const ir = irRate(horizonDays);
  const closest = (ix: TesouroLite["indexer"]) => tesouro
    .filter((b) => b.indexer === ix && !b.semiannualCoupons && !/renda|educa/i.test(b.name) && new Date(b.maturity) > today)
    .sort((a, b) => Math.abs(+new Date(a.maturity) - +target) - Math.abs(+new Date(b.maturity) - +target))[0];
  const opts: Option[] = [];
  const selic = closest("Selic");
  if (selic) {
    const g = cdi + 0.001 + selic.buyRate / 100;
    opts.push({ id: "selic", title: selic.name, where: "Tesouro Direto", rateText: `Selic + ${selic.buyRate.toFixed(4).replace(".", ",")}%`, gross: g, net: (g - custody) * (1 - ir), note: "Liquidez diária, risco soberano; acompanha a Selic", line: h.indexer === "cdi" || h.indexer === "selic" || h.indexer === "cdi+" });
  }
  const pre = closest("Prefixado");
  if (pre) {
    const g = pre.buyRate / 100;
    opts.push({ id: "pre", title: pre.name, where: "Tesouro Direto", rateText: `${pre.buyRate.toFixed(2).replace(".", ",")}% a.a.`, gross: g, net: (g - custody) * (1 - irRate(Math.max(1, daysUntil(pre.maturity, today)))), note: `Trava a taxa até ${fmtDate(pre.maturity)}; vender antes paga o preço de mercado do dia`, line: h.indexer === "pre" });
  }
  const ip = closest("IPCA+");
  if (ip) {
    const g = (1 + ipca) * (1 + ip.buyRate / 100) - 1;
    opts.push({ id: "ipca", title: ip.name, where: "Tesouro Direto", rateText: `IPCA + ${ip.buyRate.toFixed(2).replace(".", ",")}%`, gross: g, net: (g - custody) * (1 - irRate(Math.max(1, daysUntil(ip.maturity, today)))), note: `Protege da inflação até ${fmtDate(ip.maturity)} (projeção com IPCA de 12 meses de ${(ipca * 100).toFixed(2).replace(".", ",")}%)`, line: h.indexer === "ipca+" });
  }
  // Mesma linha do título que vence: a taxa mínima que uma nova oferta precisa ter para valer a pena
  const best = opts.reduce((m, o) => Math.max(m, o.net), 0);
  // Lei 15.588/2026: IR de 5% para LCI/LCA/CRI/CRA emitidas a partir de 2027. Reinvestir no vencimento = título novo.
  const from2027 = (h.maturity ? new Date(h.maturity) : today) >= new Date("2027-01-01T00:00:00");
  const plNote = (net: number) => from2027 ? ` Atenção: uma nova emitida a partir de 2027 paga 5% de IR (Lei 15.588/2026), e o líquido cai para cerca de ${(net * 95).toFixed(2).replace(".", ",")}% a.a.` : "";
  if (h.indexer === "cdi" && h.rate) {
    // A reinvestida é um título novo, emitido no vencimento da atual.
    const newRate = fixedTaxRate({ kind: h.kind, incentivada: h.incentivada, buyDate: (h.maturity ?? isoToday(today)) });
    const cur = cdiPctAnnual(cdi, h.rate / 100) * (1 - (newRate ?? irRate(horizonDays)));
    const free = newRate === 0, five = newRate === IR5;
    opts.unshift({
      id: "same", title: `${kindLabel(h.kind)} com pelo menos ${String(+h.rate.toFixed(1)).replace(".", ",")}% do CDI`, where: "Seus bancos e corretoras", rateText: rateLabel(h),
      gross: cdiPctAnnual(cdi, h.rate / 100), net: cur,
      note: free ? `Isento de IR. Um CDB precisaria pagar ${(cdiPctFor(cdi, cur / (1 - ir)) * 100).toFixed(1).replace(".", ",")}% do CDI para empatar.${plNote(cur)}`
        : five ? `Emitida a partir de 2027, paga 5% de IR (Lei 15.588/2026). Um CDB empata pagando ${(cdiPctFor(cdi, cur / (1 - ir)) * 100).toFixed(1).replace(".", ",")}% do CDI.`
        : from2027 ? `Uma LCI ou LCA emitida a partir de 2027 (IR de 5%) empata pagando ${(cdiPctFor(cdi, cur / (1 - IR5)) * 100).toFixed(1).replace(".", ",")}% do CDI` : `Uma LCI ou LCA empata pagando ${(cdiPctFor(cdi, cur) * 100).toFixed(1).replace(".", ",")}% do CDI`,
      line: true,
    });
  }
  if (best > 0) {
    const cdbMin = cdiPctFor(cdi, best / (1 - ir)) * 100, lciMin = cdiPctFor(cdi, best) * 100;
    opts.push({ id: "alvo", title: "Alvo mínimo para ofertas de banco", where: "Seus bancos e corretoras", rateText: `CDB ≥ ${cdbMin.toFixed(0)}% · LCI/LCA ≥ ${lciMin.toFixed(0)}% do CDI`, gross: best / (1 - ir), net: best,
      note: `Abaixo disso, o Tesouro rende mais líquido no mesmo prazo, com risco soberano.${from2027 ? ` LCI/LCA emitidas a partir de 2027 pagam 5% de IR (Lei 15.588/2026) e precisam de ${(lciMin / 0.95).toFixed(0)}% do CDI.` : ""}`, line: false });
  }
  return opts.sort((a, b) => b.net - a.net);
}

/** Leitura da curva: prefixado do prazo × CDI de hoje indica se o mercado espera juros mais baixos ou mais altos. */
export function curveRead(tesouro: TesouroLite[], cdi: number, horizonDays: number, today = new Date()) {
  const target = +today + horizonDays * 86400000;
  const pre = tesouro.filter((b) => b.indexer === "Prefixado" && !b.semiannualCoupons && new Date(b.maturity) > today)
    .sort((a, b) => Math.abs(+new Date(a.maturity) - target) - Math.abs(+new Date(b.maturity) - target))[0];
  if (!pre) return null;
  const diff = pre.buyRate - cdi * 100;
  const text = diff < -0.3 ? `O ${pre.name} paga ${pre.buyRate.toFixed(2).replace(".", ",")}% a.a., abaixo do CDI de hoje: o mercado espera queda de juros. Travar uma taxa (prefixado ou IPCA+) protege o rendimento se o CDI cair.`
    : diff > 0.3 ? `O ${pre.name} paga ${pre.buyRate.toFixed(2).replace(".", ",")}% a.a., acima do CDI de hoje: o mercado espera juros mais altos. Pós-fixado acompanha uma eventual alta.`
      : `O ${pre.name} paga ${pre.buyRate.toFixed(2).replace(".", ",")}% a.a., perto do CDI de hoje: o mercado não espera grande mudança de juros nesse prazo.`;
  return { bond: pre, diff, text };
}

export const fmtDate = (isoDate: string) => { const [y, m, d] = isoDate.split("-"); return `${d}/${m}/${y}`; };

// ───────────────────────── Bancos e corretoras ─────────────────────────

export type Broker = { id: string; name: string; url: string; kind: "corretora" | "banco" | "outro" };
export const BROKERS: Broker[] = [
  { id: "xp", name: "XP Investimentos", url: "https://www.xpi.com.br", kind: "corretora" },
  { id: "rico", name: "Rico", url: "https://www.rico.com.vc", kind: "corretora" },
  { id: "clear", name: "Clear Corretora", url: "https://www.clear.com.br", kind: "corretora" },
  { id: "btg", name: "BTG Pactual", url: "https://www.btgpactual.com", kind: "corretora" },
  { id: "nuinvest", name: "Nubank / NuInvest", url: "https://nubank.com.br", kind: "banco" },
  { id: "inter", name: "Inter Invest", url: "https://inter.co", kind: "banco" },
  { id: "itau", name: "Itaú / íon", url: "https://www.itau.com.br", kind: "banco" },
  { id: "bradesco", name: "Bradesco / Ágora", url: "https://banco.bradesco", kind: "banco" },
  { id: "santander", name: "Santander", url: "https://www.santander.com.br", kind: "banco" },
  { id: "bb", name: "Banco do Brasil", url: "https://www.bb.com.br", kind: "banco" },
  { id: "caixa", name: "Caixa", url: "https://www.caixa.gov.br", kind: "banco" },
  { id: "c6", name: "C6 Bank", url: "https://www.c6bank.com.br", kind: "banco" },
  { id: "genial", name: "Genial Investimentos", url: "https://www.genialinvestimentos.com.br", kind: "corretora" },
  { id: "orama", name: "Órama", url: "https://www.orama.com.br", kind: "corretora" },
  { id: "warren", name: "Warren", url: "https://warren.com.br", kind: "corretora" },
  { id: "toro", name: "Toro Investimentos", url: "https://www.toroinvestimentos.com.br", kind: "corretora" },
  { id: "safra", name: "Safra", url: "https://www.safra.com.br", kind: "banco" },
  { id: "daycoval", name: "Daycoval", url: "https://www.daycoval.com.br", kind: "banco" },
  { id: "pan", name: "Banco Pan", url: "https://www.bancopan.com.br", kind: "banco" },
  { id: "bv", name: "Banco BV", url: "https://www.bv.com.br", kind: "banco" },
  { id: "pagbank", name: "PagBank", url: "https://pagbank.com.br", kind: "banco" },
  { id: "mercadopago", name: "Mercado Pago", url: "https://www.mercadopago.com.br", kind: "banco" },
  { id: "picpay", name: "PicPay", url: "https://picpay.com", kind: "banco" },
  { id: "sicredi", name: "Sicredi", url: "https://www.sicredi.com.br", kind: "banco" },
  { id: "sicoob", name: "Sicoob", url: "https://www.sicoob.com.br", kind: "banco" },
  { id: "mirae", name: "Mirae Asset", url: "https://www.miraeasset.com.br", kind: "corretora" },
  { id: "modal", name: "Modalmais", url: "https://www.modalmais.com.br", kind: "corretora" },
  { id: "avenue", name: "Avenue (exterior)", url: "https://avenue.us", kind: "corretora" },
  { id: "binance", name: "Binance", url: "https://www.binance.com/pt-BR", kind: "outro" },
  { id: "mb", name: "Mercado Bitcoin", url: "https://www.mercadobitcoin.com.br", kind: "outro" },
  { id: "tesouro", name: "Tesouro Direto (app oficial)", url: "https://www.tesourodireto.com.br", kind: "outro" },
];


// ───────────────────────── Desempenho: cripto, renda fixa estimada e dados faltantes ─────────────────────────

/** Símbolo → identificador da CoinGecko (os mais negociados no Brasil). Aceita também o id direto. */
export const CRYPTO_IDS: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", USDT: "tether", USDC: "usd-coin", BNB: "binancecoin", XRP: "ripple",
  ADA: "cardano", DOGE: "dogecoin", AVAX: "avalanche-2", DOT: "polkadot", LINK: "chainlink", MATIC: "matic-network", POL: "polygon-ecosystem-token",
  LTC: "litecoin", TRX: "tron", TON: "the-open-network", SHIB: "shiba-inu", UNI: "uniswap", ATOM: "cosmos", XLM: "stellar",
  NEAR: "near", APT: "aptos", ARB: "arbitrum", OP: "optimism", SUI: "sui", PEPE: "pepe", BCH: "bitcoin-cash", AAVE: "aave",
};
export function cryptoIdOf(name: string): string | null {
  const t = name.trim();
  const sym = t.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (CRYPTO_IDS[sym]) return CRYPTO_IDS[sym];
  const lower = t.toLowerCase();
  if (Object.values(CRYPTO_IDS).includes(lower)) return lower;
  const byName: Record<string, string> = { bitcoin: "bitcoin", ethereum: "ethereum", solana: "solana", cardano: "cardano", dogecoin: "dogecoin", ripple: "ripple", litecoin: "litecoin" };
  return byName[lower] ?? (/^[a-z0-9-]{3,40}$/.test(lower) ? lower : null);
}

export type RfEstimate = { days: number; gross: number; ir: number; irRate: number; net: number; ret: number; toMaturity: number | null };

/**
 * Valor estimado hoje de uma aplicação de renda fixa a partir do valor aplicado, data e taxa,
 * supondo CDI e IPCA constantes nos valores atuais (estimativa, não o extrato da instituição).
 */
export function rfEstimate(h: Holding, cdi: number, ipca: number, today = new Date()): RfEstimate | null {
  if (!h.invested || !h.buyDate) return null;
  const days = -daysUntil(h.buyDate, today);
  if (days < 0) return null;
  const r = (h.rate ?? 0) / 100;
  let annual: number;
  if (h.kind === "poupanca") annual = cdi > 0.085 ? Math.pow(1.005, 12) - 1 : cdi * 0.7;
  else switch (h.indexer) {
    case "cdi": annual = cdiPctAnnual(cdi, r); break;
    case "cdi+": annual = (1 + cdi) * (1 + r) - 1; break;
    case "ipca+": annual = (1 + ipca) * (1 + r) - 1; break;
    case "pre": annual = r; break;
    case "selic": annual = cdi + 0.001 + r; break;
    default: return null;
  }
  const years = days / 365; // dias corridos em anos (aproximação de dias úteis)
  const gross = h.invested * Math.pow(1 + annual, years);
  const rate = fixedTaxRate(h, today) ?? irRate(days);
  const ir = Math.max(0, gross - h.invested) * rate;
  const net = gross - ir;
  return { days, gross, ir, irRate: rate, net, ret: (net / h.invested - 1) * 100, toMaturity: h.maturity ? daysUntil(h.maturity, today) : null };
}

/** Informações que faltam para avaliar bem cada ativo. */
export function missingInfo(h: Holding): string[] {
  const m: string[] = [];
  if (isRV(h.kind) || h.kind === "cripto") {
    if (!h.qty) m.push("quantidade");
    if (!h.avgPrice) m.push("preço médio");
  } else if (isRF(h.kind)) {
    if (!h.value && !h.invested) m.push("valor");
    if (h.kind !== "poupanca") {
      if (!h.indexer) m.push("indexador");
      if (h.indexer && h.indexer !== "selic" && h.rate == null) m.push("taxa");
      if (!h.maturity) m.push("vencimento");
    }
    if (!h.invested || !h.buyDate) m.push("valor aplicado e data");
  } else if (!h.value && !h.invested) m.push("valor");
  return m;
}

// ───────────────────────── Importação sem duplicar ─────────────────────────

/**
 * Mesma posição = mesmo ativo, instituição e vencimento.
 * Bolsa: o código basta, sem o tipo (a B3 pode reclassificar o palpite: ETF, FII, unit). Instituição: compara as
 * palavras próprias do nome ("XP" em "XP INVESTIMENTOS CCTVM S/A"), porque o PDF quebra ou corta o nome em linhas;
 * sem nome próprio de um dos lados, não impede a junção.
 */
const GENERIC = /^(banco|bco|s|a|sa|s\/a|ltda|cctvm|ctvm|dtvm|investimentos?|corretora|de|do|da|dos|valores|mobiliarios|titulos|cambio|me|e)$/;
const brokerWords = (b?: string | null) => strip(b ?? "").split(/[\s/.,()-]+/).filter((w) => w.length > 1 && !GENERIC.test(w) && !/^\d+$/.test(w));
export const holdingKey = (h: Holding) =>
  [isRV(h.kind) ? "rv" : h.kind, strip(h.name).replace(/\s+/g, " "), isRV(h.kind) ? "" : h.maturity ?? ""].join("|");
export function sameHolding(a: Holding, b: Holding) {
  if (holdingKey(a) !== holdingKey(b)) return false;
  const wa = brokerWords(a.broker), wb = brokerWords(b.broker);
  return !wa.length || !wb.length || wa.some((w) => wb.includes(w));
}

/**
 * Junta posições importadas com as que já existem: atualiza quantidade e valor das repetidas
 * (mantendo o que a pessoa completou à mão, como taxa e preço médio) e acrescenta as novas.
 */
export function mergeHoldings(cur: Holding[], incoming: Holding[]) {
  const out = [...cur];
  let added = 0, updated = 0;
  for (const h of incoming) {
    const i = out.findIndex((x) => sameHolding(x, h));
    if (i < 0) { out.push(h); added++; continue; }
    const old = out[i];
    const pick = <K extends keyof Holding>(k: K) => (h[k] != null && h[k] !== "" ? h[k] : old[k]);
    out[i] = { ...old, qty: pick("qty"), value: pick("value"), indexer: pick("indexer"), rate: pick("rate"), issuer: pick("issuer"),
      buyDate: pick("buyDate"), invested: pick("invested"), avgPrice: old.avgPrice ?? h.avgPrice };
    updated++;
  }
  return { list: out, added, updated };
}

/** Resumo por tipo para a mensagem de importação: "2 ações, 1 FII, 2 Tesouro Direto". */
export function kindSummary(list: Holding[]) {
  const n = new Map<Kind, number>();
  list.forEach((h) => n.set(h.kind, (n.get(h.kind) ?? 0) + 1));
  const short: Partial<Record<Kind, [string, string]>> = { acao: ["ação", "ações"], fii: ["FII", "FIIs"], etf: ["ETF", "ETFs"], bdr: ["BDR", "BDRs"], tesouro: ["Tesouro Direto", "Tesouro Direto"] };
  return [...n].map(([k, c]) => `${c} ${short[k] ? short[k]![c > 1 ? 1 : 0] : kindLabel(k)}`).join(", ");
}

// ───────────────────────── Extratos de movimentação e negociação da B3 ─────────────────────────

/** Movimentações que mudam a quantidade em custódia (as de dinheiro, como dividendos e rendimentos, não mudam). */
const QTY_MOVE = /transfer|liquida|desdobr|bonifica|grupament|fracao em ativos|leilao de fracao|incorpora|^compra|^venda|resgate|vencimento|conversao|cisao/;
const CASH_MOVE = /rendimento|dividendo|juros|amortiza|subscri|cessao|direito|restitui|premio|reembolso/;
/** Proventos pagos sobre a posição: a quantidade da linha é o que a pessoa tinha naquele dia. */
const SNAPSHOT_MOVE = /rendimento|dividendo|juros|amortiza/;

/** "LCA - 25F0000001 - BANCO EXEMPLO S/A" → título "LCA - 25F0000001", emissor "BANCO EXEMPLO S/A". */
function rfProduct(text: string): { kind: Kind; key: string; name: string; issuer: string | null } | null {
  const kind = kindFromProduct(text);
  if (!kind || !isRF(kind) || kind === "poupanca") return null;
  const parts = text.split(/\s+-\s+|\s+-$/).map((p) => p.trim()).filter(Boolean);
  const name = parts.slice(0, 2).join(" - ");
  return { kind, key: strip(name).replace(/\s+/g, ""), name, issuer: parts[2] ?? null };
}

/**
 * Extrato de Negociação (Compra/Venda com preço) ou de Movimentação (Crédito/Débito) da B3, em Excel ou PDF:
 * soma as quantidades por ativo e calcula o preço médio pelas compras (custo médio ponderado,
 * que cai na proporção das vendas). Proventos do período dizem quanto a pessoa tinha no dia do pagamento,
 * o que completa a posição de quem comprou antes do período. Devolve só o que continua em carteira.
 */
export function tradesToHoldings(rows: unknown[][]): Holding[] {
  const keyOf = (c: unknown) => (typeof c === "string" ? headKey(c) : "");
  const hi = rows.findIndex((r) => {
    const k = r.map(keyOf);
    return (k.includes("tipo de movimentacao") || k.includes("entrada saida")) && k.some((x) => /codigo de negociacao|produto/.test(x));
  });
  if (hi < 0) return [];
  const head = rows[hi].map(keyOf);
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const c = {
    dir: col(/^entrada saida$/), type: col(/^(tipo de movimentacao|movimentacao)$/), code: col(/^codigo de negociacao$/), product: col(/^produto$/),
    qty: col(/^quantidade$/), price: col(/^(preco|preco unitario)$/), value: col(/^(valor|valor da operacao)$/), broker: col(/^instituicao$/),
    date: col(/^(data|data do negocio|data da operacao)$/),
  };
  if (c.qty < 0 || (c.code < 0 && c.product < 0)) return [];
  const movement = c.dir >= 0;
  type Pos = { qty: number; cost: number; costKnown: boolean; broker: string | null; kind: Kind; name: string; issuer: string | null; buyDate: string | null; rf: boolean };
  const pos = new Map<string, Pos>();
  // No mesmo dia: primeiro o provento (posição do dia), depois as entradas e por último as saídas
  // (o título que paga juros e vence no mesmo dia sai da carteira; a transferência entre corretoras não zera o custo)
  const rank = (r: unknown[]) => {
    const t = strip(String(r[c.type] ?? "")), dr = strip(String(c.dir >= 0 ? r[c.dir] ?? "" : ""));
    if (c.dir >= 0 && SNAPSHOT_MOVE.test(t)) return 0;
    if (/debito|saida/.test(dr) || (!dr && /vencimento|resgate|leilao de fracao|grupament|^venda$/.test(t))) return 2;
    return 1;
  };
  const list = rows.slice(hi + 1).map((r, i) => ({ r, i, d: c.date >= 0 ? toIsoDate(r[c.date]) : null, k: rank(r) }));
  // O extrato da B3 vem do mais novo para o mais antigo: a conta precisa andar no tempo
  if (list.some((x) => x.d)) list.sort((a, b) => (a.d ?? "").localeCompare(b.d ?? "") || a.k - b.k || b.i - a.i);
  for (const { r, d } of list) {
    const txt = (i: number) => (i >= 0 && r[i] != null ? String(r[i]).trim() : "");
    const productText = txt(c.product);
    const raw = (txt(c.code) || productText).toUpperCase();
    // Mercado fracionário (PETR4F) é o mesmo ativo
    const tk = raw.replace(/^([A-Z]{4}\d{1,2}B?)F\b/, "$1").match(TICKER)?.[1];
    const rf = tk ? null : rfProduct(productText);
    if (!tk && !rf) continue;
    const key = tk ?? `rf:${rf!.key}`;
    const type = strip(txt(c.type)), dir = strip(txt(c.dir));
    const q = brNum(r[c.qty]);
    if (q == null || q <= 0) continue;
    const kindOf = (): Kind => {
      if (rf) return rf.kind;
      const k = kindFromProduct(productText);
      if (k && isRV(k)) return k;
      // "TAEE11 - TRANSMISSORA ALIANCA ... S/A" é unit de ação, não fundo
      if (/\bs\.?\/?a\.?(\s|$)/i.test(productText) && !/fundo|fdo|fii|imob/i.test(productText)) return "acao";
      return guessKind(tk!) ?? "acao";
    };
    const p = pos.get(key) ?? { qty: 0, cost: 0, costKnown: true, broker: null, kind: kindOf(), name: rf ? rf.name : tk!, issuer: rf?.issuer ?? null, buyDate: null, rf: !!rf };
    if (!p.issuer && rf?.issuer) p.issuer = rf.issuer;
    pos.set(key, p);
    const broker = txt(c.broker) || null;
    if (movement && SNAPSHOT_MOVE.test(type) && !/subscri|cessao|direito/.test(type)) {
      // Provento: a quantidade da linha é a posição no dia. Se ela é maior que a conta do período, houve compra
      // antes do extrato, de preço desconhecido: o preço médio fica para a pessoa completar
      if (q > p.qty + 1e-9) p.costKnown = false;
      if (Math.abs(p.qty - q) > 1e-9) { const avg = p.qty > 0 ? p.cost / p.qty : 0; p.qty = q; p.cost = avg * q; }
      p.broker ??= broker;
      continue;
    }
    if (movement && (CASH_MOVE.test(type) || !QTY_MOVE.test(type))) continue; // Movimentação: só o que mexe na quantidade
    let buy = movement ? /credito|entrada/.test(dir) : /compra|^c$/.test(type);
    let sell = movement ? /debito|saida/.test(dir) : /venda|^v$/.test(type);
    if (movement && !buy && !sell) {
      // PDF sem a seta de entrada/saída: vai pelo nome da movimentação; transferência entre corretoras não muda o total
      if (/vencimento|resgate|leilao de fracao|grupament/.test(type) || /^venda$/.test(type)) sell = true;
      else if (/transferencia$|sem financeiro|custodia/.test(type)) continue;
      else if (/compra|liquida|bonifica|desdobr|fracao em ativos|incorpora|conversao/.test(type)) buy = true;
    }
    if (!buy && !sell) continue;
    if (buy) {
      const price = brNum(r[c.price]) ?? (() => { const v = brNum(r[c.value]); return v != null ? v / q : null; })();
      // Bonificação, desdobramento e transferência entre corretoras entram sem custo novo (o preço médio cai ou fica igual)
      const free = /desdobr|bonifica|fracao|sem financeiro/.test(type);
      const avg = p.qty > 0 ? p.cost / p.qty : 0;
      p.cost += free ? (/sem financeiro/.test(type) ? (avg || price || 0) * q : 0) : (price ?? 0) * q;
      p.qty += q;
      if (broker) p.broker = broker;
      if (p.rf && !free && d) p.buyDate ??= d;
    } else {
      const avg = p.qty > 0 ? p.cost / p.qty : 0;
      p.qty -= q; p.cost -= avg * q;
      if (p.qty <= 1e-9) { p.qty = 0; p.cost = 0; }
    }
  }
  return [...pos.values()].filter((p) => p.qty > 0).map((p) => ({
    id: uid(), kind: p.kind, name: p.name, qty: p.rf ? null : Math.round(p.qty * 1e6) / 1e6,
    // Renda fixa: o extrato traz a quantidade de títulos e o preço unitário de compra, que dão o valor aplicado
    value: null, invested: p.rf && p.costKnown && p.cost > 0 ? Math.round(p.cost * 100) / 100 : null,
    avgPrice: !p.rf && p.costKnown && p.cost > 0 ? Math.round((p.cost / p.qty) * 100) / 100 : null,
    issuer: p.issuer, indexer: null, rate: null, maturity: null, broker: p.broker, buyDate: p.rf ? p.buyDate : null,
  }));
}

/**
 * Última tentativa para PDFs sem tabela reconhecível: lê linha a linha.
 * Bolsa: o código de negociação seguido da quantidade (o último número da linha é o valor atualizado).
 * Renda fixa: tipo do título, emissor, vencimento e o último valor em reais da linha.
 */
export function textHoldings(lines: string[]): Holding[] {
  const out: Holding[] = [];
  const seen = new Set<string>();
  const NUM = /^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/;
  for (const line of lines) {
    const toks = line.split(/\s+/).filter(Boolean);
    const up = toks.map((t) => t.toUpperCase().replace(/[^A-Z0-9]/g, ""));
    let last = -1;
    up.forEach((t, i) => { if (new RegExp(`^${TICKER.source}$`).test(t)) last = i; });
    if (last >= 0) {
      const tk = up[last];
      const nums = toks.slice(last + 1).filter((t) => NUM.test(t));
      const qty = nums.length ? brNum(nums[0]) : null;
      if (!qty || qty <= 0 || seen.has(tk)) continue;
      const value = nums.length >= 3 ? brNum(nums.at(-1)) : null;
      seen.add(tk);
      const k = kindFromProduct(line);
      out.push({ id: uid(), kind: k && isRV(k) ? k : guessKind(tk) ?? "acao", name: tk, qty, value: value && value > 0 ? value : null, avgPrice: null, issuer: null, indexer: null, rate: null, maturity: null, broker: null, buyDate: null, invested: null });
      continue;
    }
    const k = kindFromProduct(line);
    if (!k || !isRF(k) || k === "poupanca") continue;
    const money = toks.filter((t) => /^\d{1,3}(\.\d{3})*,\d{2}$/.test(t)).map(brNum).filter((v): v is number => v != null && v > 0);
    const dates = toks.filter((t) => /^\d{2}\/\d{2}\/\d{4}$/.test(t));
    if (!money.length) continue;
    const name = line.split(/\s{2,}|\s(?=\d{2}\/\d{2}\/\d{4})/)[0].trim().slice(0, 60);
    out.push({
      id: uid(), kind: k, name: k === "tesouro" ? (line.match(/tesouro\s+[^\d]*\d{4}/i)?.[0] ?? name) : name, qty: null, value: money.at(-1)!,
      issuer: k !== "tesouro" ? (line.match(/-\s*([A-ZÀ-Ú][A-ZÀ-Ú0-9 .&/]+?(?:S\/?A|S\.A\.|LTDA)?)(?=\s{2,}|\s+\d|$)/)?.[1]?.trim() ?? null) : null,
      indexer: indexerFrom(line), rate: null, maturity: dates.length ? toIsoDate(dates.at(-1)) : null, broker: null,
      buyDate: dates.length > 1 ? toIsoDate(dates[0]) : null, invested: null,
    });
  }
  return out;
}
