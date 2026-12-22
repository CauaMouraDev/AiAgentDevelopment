/** Fórmulas em LaTeX que o modelo às vezes escreve viram texto comum (o chat não desenha LaTeX). */
const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", n: "ⁿ", "-": "⁻" };
const inner = (s: string) => {
  let t = s.trim();
  for (let i = 0; i < 4 && /\\[dt]?frac\s*\{/.test(t); i++) t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1) / ($2)");
  return t
    .replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{([^{}]*)\}/g, "$1")
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)")
    .replace(/\\(?:left|right|big|Big)\b\s*/g, "").replace(/\\times\b/g, "×").replace(/\\cdot\b/g, "·").replace(/\\div\b/g, "÷")
    .replace(/\\approx\b/g, "≈").replace(/\\leq?\b/g, "≤").replace(/\\geq?\b/g, "≥").replace(/\\neq\b/g, "≠").replace(/\\sum\b/g, "Σ").replace(/\\prod\b/g, "Π")
    .replace(/\{,\}/g, ",").replace(/\\([%$_&#])/g, "$1").replace(/\\(?:quad|qquad)\b|\\[,;:! ]/g, " ")
    .replace(/\^\{([^{}]*)\}/g, (_m, e: string) => ([...e].every((c) => SUP[c]) ? [...e].map((c) => SUP[c]).join("") : `^(${e})`))
    .replace(/\^([0-9n])/g, (_m, c: string) => SUP[c])
    .replace(/_\{([^{}]*)\}/g, "_$1").replace(/[{}]/g, "").replace(/\*/g, "×").replace(/ {2,}/g, " ").trim();
};
export function plainMath(s: string) {
  return s
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, x: string) => `\n\n${inner(x)}\n\n`)
    .replace(/\$\$([\s\S]*?)\$\$/g, (_m, x: string) => `\n\n${inner(x)}\n\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, x: string) => inner(x));
}
