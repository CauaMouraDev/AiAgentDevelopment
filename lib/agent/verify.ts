/**
 * Conferência automática das respostas do FinAgent AI.
 *
 * Cada valor em reais (R$) e cada percentual (%) da resposta final precisa sair de um número
 * que as ferramentas devolveram (cálculos da Monixing, Banco Central, B3, Tesouro, CoinGecko),
 * de um número que a própria pessoa escreveu, ou de uma conta direta entre eles
 * (diferença, soma ou variação percentual). Valores sem origem são listados para conferência.
 */

export type Claim = { text: string; value: number; kind: "brl" | "pct"; tol: number; dec: number };
export type CheckResult = { checked: number; unverified: string[] };

const SCALE: Record<string, number> = { k: 1e3, mil: 1e3, milhão: 1e6, milhao: 1e6, milhões: 1e6, milhoes: 1e6, mi: 1e6, bilhão: 1e9, bilhao: 1e9, bilhões: 1e9, bilhoes: 1e9, bi: 1e9 };

/** "1.234,56" → 1234.56 e casas decimais exibidas */
function brNumber(s: string): { v: number; dec: number } | null {
  const t = s.trim().replace(/[\s\u00a0\u202f\u2009]/g, ".").replace(/\.{2,}/g, ".");
  if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(t)) return null;
  const dec = t.includes(",") ? t.split(",")[1].length : 0;
  const v = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(v) ? { v, dec } : null;
}

/** Valores em R$ e percentuais escritos na resposta (formato brasileiro). */
export function extractClaims(text: string): Claim[] {
  const out: Claim[] = [];
  const clean = text.replace(/[\u00a0\u202f\u2009]/g, " ");
  // Milhar com ponto ou espaço: "R$ 22.441,08" ou "R$ 22 441,08"
  const money = /R\$\s?(-?\d{1,3}(?:[. ]\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?)(?:\s?(k|mil|milh(?:ão|ao|ões|oes)|mi|bilh(?:ão|ao|ões|oes)|bi)\b)?/gi;
  for (const m of clean.matchAll(money)) {
    const n = brNumber(m[1]);
    if (!n) continue;
    const k = m[2] ? SCALE[m[2].toLowerCase()] ?? 1 : 1;
    out.push({ text: m[0].trim(), value: n.v * k, kind: "brl", tol: (0.5 * 10 ** -n.dec) * k + 1e-9, dec: k > 1 ? 0 : n.dec });
  }
  const pct = /(?<![\d.,])(-?\d+(?:,\d+)?)\s?%/g;
  for (const m of clean.matchAll(pct)) {
    const n = brNumber(m[1]);
    if (!n) continue;
    out.push({ text: m[0].trim(), value: n.v, kind: "pct", tol: 0.5 * 10 ** -n.dec + 1e-9, dec: n.dec });
  }
  return out;
}

/** Todos os números de um texto de ferramenta (JSON ou texto livre). */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "number" && Number.isFinite(v)) out.push(v);
    else if (typeof v === "string") out.push(...numbersInText(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  try { walk(JSON.parse(text)); } catch { out.push(...numbersInText(text)); }
  return out;
}

function numbersInText(s: string): number[] {
  const out: number[] = [];
  for (const m of s.matchAll(/-?\d[\d.,]*/g)) {
    const raw = m[0].replace(/[.,]$/, "");
    const br = brNumber(raw);
    if (br) out.push(br.v);
    // formato americano: 1234.56 ou 1,234.56
    if (/^-?\d+(\.\d+)?$|^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw)) out.push(Number(raw.replace(/,/g, "")));
  }
  return out;
}

/** Constantes de regra: tabela regressiva do IR, IR de 5% (Lei 15.588), 100% do CDI e limites do FGC (R$ 250 mil por instituição, R$ 1 milhão a cada 4 anos). */
const RULES = [22.5, 20, 17.5, 15, 5, 0, 100, 250_000, 1_000_000];
const MAX_BASE = 400;

/**
 * Confere cada valor da resposta com os números de origem.
 * `sources`: resultados e argumentos das ferramentas; `userText`: mensagens da pessoa.
 */
export function checkAnswer(answer: string, sources: string[], userText: string): CheckResult {
  const claims = extractClaims(answer);
  if (!claims.length) return { checked: 0, unverified: [] };
  const raw = [...sources.flatMap(numbersIn), ...numbersInText(userText), ...extractClaims(userText).map((c) => c.value), ...RULES];
  // Percentuais podem vir como fração (0,1325) ou já em % (13,25)
  const base = [...new Set(raw.flatMap((v) => [v, v * 100, v / 100]).map((v) => Math.round(v * 1e8) / 1e8))].slice(0, MAX_BASE * 3);
  const money = [...new Set(raw.filter((v) => Math.abs(v) >= 1 && v !== 100))].slice(0, MAX_BASE);

  const near = (c: Claim, v: number) => Math.abs(Math.abs(c.value) - Math.abs(v)) <= c.tol;
  // Contas entre dois números só valem para valores com centavos ou duas casas (senão casam por acaso)
  const pp = raw.filter((v) => Math.abs(v) <= 100);
  const derived = (c: Claim) => {
    // diferença em pontos percentuais (ex.: 11,86% − 10,07% = 1,79%), aceita com uma casa
    if (c.kind === "pct" && c.dec >= 1 && pp.some((a) => pp.some((b) => a !== b && near(c, a - b)))) return true;
    if (c.dec < 2) return false;
    for (let i = 0; i < money.length; i++) {
      for (let j = 0; j < money.length; j++) {
        if (i === j) continue;
        const a = money[i], b = money[j];
        if (c.kind === "brl" && (near(c, a - b) || (i < j && near(c, a + b)))) return true;
        if (c.kind === "pct" && b !== 0 && (near(c, (a / b - 1) * 100) || near(c, (a / b) * 100))) return true;
      }
    }
    return false;
  };

  const unverified: string[] = [];
  for (const c of claims) {
    if (base.some((v) => near(c, v)) || derived(c)) continue;
    if (!unverified.includes(c.text)) unverified.push(c.text);
  }
  return { checked: claims.length, unverified };
}
