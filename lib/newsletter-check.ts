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

/** Remove caracteres invisíveis que o modelo às vezes põe entre os parênteses das citações. */
export const plainText = (s: string) => s.replace(/[\u200b\u200c\u2060\ufeff]/g, "");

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
