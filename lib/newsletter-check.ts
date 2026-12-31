const NUM = /\d+(?:[.,]\d+)*/g;
const TICKER = /\b[A-Z]{4}\d{1,2}\b|\(([A-Z][A-Z0-9]{2,5})\)/g;
const EX_ROLE = /(?<![\p{L}\d])ex-\p{L}+/giu;
const normNum = (n: string) => n.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".").replace(/\.0+$/, "");
const hyphens = (s: string) => s.replace(/[\u2010\u2011\u2012\u2013]/g, "-");

/**
 * Checagem automática da newsletter: remove frases com números, códigos de ativos ou cargos "ex-..." que não
 * aparecem nas manchetes nem nos dados enviados ao modelo. Vale para o texto inteiro da IA, sem exceção de seção.
 */
export function factCheck(body: string, allowedText: string): { text: string; removed: number } {
  const allowedNums = new Set((allowedText.match(NUM) ?? []).map(normNum));
  const allowedLower = hyphens(allowedText).toLowerCase();
  const okNum = (n: string) => {
    const v = normNum(n);
    if (allowedNums.has(v)) return true;
    const i = Number(v);
    return Number.isInteger(i) && (i <= 10 || (i >= 2020 && i <= 2030));
  };
  const sentenceOk = (sentence: string) => {
    const plain = hyphens(sentence.replace(/\(\s*\[?N\d+\]?\s*\)|\[N\d+\]/g, ""));
    for (const n of plain.match(NUM) ?? []) if (!okNum(n)) return false;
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
    const content = line.slice(bullet.length);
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
