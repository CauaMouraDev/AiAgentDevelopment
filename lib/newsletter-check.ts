const NUM = /\d+(?:[.,]\d+)*/g;
const TICKER = /\b[A-Z]{4}\d{1,2}\b|\(([A-Z][A-Z0-9]{2,5})\)/g;
const EX_ROLE = /(?<![\p{L}\d])ex-\p{L}+/giu;
const normNum = (n: string) => n.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".").replace(/\.0+$/, "");
const hyphens = (s: string) => s.replace(/[\u2010\u2011\u2012\u2013]/g, "-");

/**
 * Manchete que pergunta ou explica ("O que a Receita pode fiscalizar", "Pix terá imposto?") não afirma nenhum fato.
 * Sem o resumo da notícia, a IA tende a responder por conta própria; por isso ela nem recebe essas manchetes.
 */
export const isExplainer = (title: string) =>
  /\?|(?:^|[:;–—]\s*)(?:o que|como|quando|quanto|quais|qual|quem|onde|por que|entenda|veja|saiba|confira|descubra)(?=\s)/i.test(title);

/** Boatos recorrentes: a frase é apagada mesmo que as palavras apareçam nas fontes. */
const RUMOR = (s: string) => /\bpix\b/i.test(s) && /impost|tax[ao]|tribut|fiscaliz|cobran/i.test(s);

/** Nomes comuns que a IA pode usar mesmo que a manchete traga a sigla ou nada. */
const COMMON = new Set(
  "brasil brasileiro brasileira estados unidos nova york banco central federal reserve tesouro direto receita selic ibovespa bitcoin ethereum solana congresso governo união dados janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(" "),
);
const words = (t: string) => t.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];

/** Nomes próprios no meio da frase que não estão nas fontes, ou sigla aberta com um nome que as fontes não trazem. */
function strangeName(plain: string, known: Set<string>, allowedLower: string): boolean {
  for (const m of plain.matchAll(/(?<=[\p{L}\d,;:%”"]\s+["“(]?)\p{Lu}\p{Ll}{2,}/gu)) {
    const w = m[0].toLowerCase();
    if (!known.has(w) && !COMMON.has(w)) return true;
  }
  for (const m of plain.matchAll(/((?:\p{Lu}\p{L}+\s+(?:d[aeo]s?\s+|e\s+)?){2,7})\(\p{Lu}{2,6}\)/gu)) {
    if (!allowedLower.includes(m[1].trim().toLowerCase())) return true;
  }
  return false;
}

const UP = /^(?:sub(?:iu|ir|iram|indo|e|em|ida)$|altas?$|avan[çc]|cresc|valoriz|salt|aument|elev|dispar)/;
const DOWN = /^(?:ca(?:iu|ir|íram|indo|em|i)$|quedas?$|recu(?:o|a|ou|aram|ando|ar)|encolh|desvaloriz|despenc|perd|baixas?$|redu[çz]|cort|derret|tomb)/;

/** Percentuais do texto com o sentido (alta ou queda) da palavra mais próxima antes deles, na mesma oração. */
function moves(text: string): Array<{ n: string; up: boolean }> {
  const out: Array<{ n: string; up: boolean }> = [];
  for (const m of text.matchAll(/(\d+(?:[.,]\d+)*)\s*%/g)) {
    const clause = text.slice(Math.max(0, m.index - 70), m.index).toLowerCase().split(/[;\n—]|[.,]\s/).pop() ?? "";
    const near = words(clause).reverse().find((w) => UP.test(w) || DOWN.test(w));
    if (near) out.push({ n: normNum(m[1]), up: UP.test(near) });
  }
  return out;
}

/** Corta a interpretação que a IA pendura no fim da frase (", reforçando...", ", o que pode..."): não vem da fonte. */
const TAIL =
  /,\s+(?:reforçando|indicando|sinalizando|refletindo|evidenciando|demonstrando|sugerindo|gerando|mantendo(?:-se)?|consolidando|mostrando|oferecendo|o que)\s(?:[^.\n(\[【]|\.(?=\d))*?(?=\s*(?:\(?\s*\[[^\]\n]{1,60}\]\s*\(|\(\s*\[?N\d|\[N\d|【|[.!?](?:\s|$)|$))/gu;
export const trimOpinion = (s: string) => s.replace(TAIL, "");

/**
 * Checagem automática da newsletter: remove frases com números, códigos de ativos, nomes próprios ou cargos "ex-..."
 * que não aparecem nas manchetes nem nos dados enviados ao modelo, além de boatos conhecidos. Vale para o texto inteiro da IA, sem exceção de seção.
 */
export function factCheck(body: string, allowedText: string): { text: string; removed: number } {
  const allowedNums = new Set((allowedText.match(NUM) ?? []).map(normNum));
  const allowedLower = hyphens(allowedText).toLowerCase();
  const known = new Set(words(allowedLower));
  const sourceMoves = moves(hyphens(allowedText));
  const okNum = (n: string) => {
    const v = normNum(n);
    if (allowedNums.has(v)) return true;
    const i = Number(v);
    return Number.isInteger(i) && (i <= 10 || (i >= 2020 && i <= 2030));
  };
  const sentenceOk = (sentence: string) => {
    const plain = hyphens(sentence.replace(/\[[^\]\n]{1,60}\]\s*\(\s*\[?N\d+\]?\s*\)|\(\s*\[?N\d+\]?\s*\)|\[N\d+\]/g, "").replace(/\*/g, ""));
    if (RUMOR(plain) || strangeName(plain, known, allowedLower)) return false;
    for (const n of plain.match(NUM) ?? []) if (!okNum(n)) return false;
    // Alta que na fonte é queda (ou o contrário) derruba a frase
    for (const x of moves(plain)) {
      const same = sourceMoves.filter((y) => y.n === x.n);
      if (same.length && !same.some((y) => y.up === x.up)) return false;
    }
    for (const m of plain.matchAll(TICKER)) if (!allowedText.includes(m[1] ?? m[0])) return false;
    for (const m of plain.match(EX_ROLE) ?? []) if (!allowedLower.includes(m.toLowerCase())) return false;
    return true;
  };

  let removed = 0;
  const out: string[] = [];
  for (const line of body.split("\n")) {
    if (/^#{1,3}\s/.test(line) || !line.trim() || line.startsWith("|") || line.startsWith("_")) {
      out.push(line);
      continue;
    }
    const bullet = line.match(/^(\s*(?:[-*]|\d+\.)\s+)/)?.[1] ?? "";
    const content = trimOpinion(line.slice(bullet.length));
    const sentences = content.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ"“(])/);
    const kept = sentences.filter((x) => {
      const ok = sentenceOk(x);
      if (!ok) removed++;
      return ok;
    });
    if (kept.length) out.push(bullet + kept.join(" "));
  }
  return { text: out.join("\n").replace(/\n{3,}/g, "\n\n"), removed };
}

/** Remove caracteres invisíveis que o modelo às vezes põe entre os parênteses das citações. */
export const plainText = (s: string) => s.replace(/[\u200b\u200c\u2060\ufeff]/g, "").replace(/\s*\[dados\]/gi, "");

/** No resumo e em "O que acompanhar", todo item precisa citar uma manchete recebida; os demais são apagados. */
export function dropUncited(body: string, codes: Set<string>): string {
  const out: string[] = [];
  let strict = false;
  let agenda = false;
  let kept = 0;
  const close = () => { if (agenda && !kept) out.push("Sem eventos citados nas fontes de hoje.", ""); };
  for (const line of body.split("\n")) {
    if (/^#{1,3}\s/.test(line)) {
      close();
      agenda = /o que acompanhar/i.test(line);
      strict = agenda || /resumo do dia/i.test(line);
      kept = 0;
      out.push(line);
      continue;
    }
    if (strict && line.trim() && !(line.match(/\bN\d+\b/g) ?? []).some((c) => codes.has(c))) continue;
    if (line.trim()) kept++;
    out.push(line);
  }
  close();
  return out.join("\n");
}

type Source = { link: string; publisher: string; title: string };

/**
 * Troca os códigos de citação pelos links reais (aceita [Veículo](N12), 【Veículo】(N12), (N12) e [N12], soltos ou
 * em grupo entre parênteses) e remove links que não vieram das manchetes. O nome do veículo vem da própria manchete.
 */
export function linkSources(body: string, codes: Map<string, Source>): { text: string; cited: Map<string, string> } {
  const cited = new Map<string, string>();
  const urls = new Set([...codes.values()].map((n) => n.link));
  const link = (code: string) => {
    const n = codes.get(code);
    if (!n) return "";
    cited.set(n.link, `${n.publisher}: ${n.title}`);
    return ` ([${n.publisher}](${n.link}))`;
  };
  const text = body
    // ([A](N1); [B](N2)) -> [A](N1) [B](N2): os parênteses de fora são postos por link()
    .replace(/\(\s*((?:\[[^\]\n]{1,60}\]\s*\(\s*\[?N\d+\]?\s*\)\s*(?:[;,]|e\b)?\s*)+)\)/g, (_m, group: string) =>
      (group.match(/\[[^\]\n]{1,60}\]\s*\(\s*\[?N\d+\]?\s*\)/g) ?? []).join(" "))
    .replace(/\s*(?:\[[^\]\n]{1,60}\]|【[^】\n]{1,60}】)\s*\(\s*\[?(N\d+)\]?\s*\)/g, (_m, code: string) => link(code))
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, label: string, url: string) =>
      urls.has(url) ? m : label,
    )
    .replace(/\s*[(\[【]\s*(N\d+)\s*[)\]】]/g, (_m, code: string) => link(code))
    .replace(/\)\)\s*\(\[/g, "), [")
    .replace(/\)\)\s*([.,;])/g, "))$1")
    .replace(/^#\s.*\n+/, "")
    // Fórmulas em LaTeX viram texto simples
    .replace(/^\s*\\?[[\]]\s*$/gm, "")
    .replace(/\\times/g, "×")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "$1 / $2")
    .replace(/\\[ ,;]/g, " ")
    // Junta fontes repetidas na mesma citação: ([A](x), [A](x), [B](y)) -> ([A](x), [B](y))
    .replace(/\)\),\s*\(\[/g, "), [")
    .replace(/\((\[[^\]]+\]\([^)]+\)(?:,\s*\[[^\]]+\]\([^)]+\))+)\)/g, (_m, group: string) => {
      const parts = group.match(/\[[^\]]+\]\([^)]+\)/g) ?? [];
      return `(${[...new Set(parts)].join(", ")})`;
    });
  return { text, cited };
}

/** Texto cortado no meio: descarta a última seção (incompleta) e devolve o resto se sobrarem ao menos cinco seções. */
export function wholeSections(text: string): string | null {
  const parts = text.trim().split(/^(?=##\s)/m).filter((p) => p.startsWith("##")).slice(0, -1);
  return parts.length >= 5 ? parts.join("").trim() : null;
}

/** Acabamento aplicado na leitura: códigos soltos, citações coladas e "em termos reais" num número comparado com a inflação. */
export function polish(markdown: string): string {
  return markdown
    .replace(/\s*\(N\d*\)/g, "")
    .replace(/\)\)\s*;\s*\(\[/g, "), [")
    // Variação real já desconta a inflação: se a frase a compara com a inflação, o número é nominal
    .replace(/(\d\s*%)\s+em termos reais(?=,?\s+(?:abaixo|acima)\s+da\s+inflação)/gi, "$1");
}
