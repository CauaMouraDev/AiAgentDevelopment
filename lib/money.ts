/**
 * Campos de dinheiro no formato brasileiro enquanto a pessoa digita: "1234567,8" vira "1.234.567,8".
 * Funções puras (sem React), para os campos do site e para testes.
 */

/** Separa o texto digitado em sinal, parte inteira e centavos, aceitando colar "R$ 1.234,56" ou "1234.56". */
function pieces(raw: string, allowNegative: boolean) {
  let s = raw.replace(/[^\d,.-]/g, "");
  const neg = allowNegative && s.trimStart().startsWith("-");
  s = s.replace(/-/g, "");
  // Ponto seguido de 1 ou 2 dígitos no fim e sem vírgula: colado no formato americano (1234.56) → decimal.
  if (!s.includes(",") && /\.\d{1,2}$/.test(s) && (s.match(/\./g) ?? []).length === 1) s = s.replace(".", ",");
  s = s.replace(/\./g, ""); // pontos são separadores de milhar
  const comma = s.indexOf(",");
  const int = (comma === -1 ? s : s.slice(0, comma)).replace(/^0+(?=\d)/, "");
  const dec = comma === -1 ? null : s.slice(comma + 1).replace(/,/g, "");
  return { neg, int, dec };
}

const group = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Texto formatado durante a digitação: milhar com ponto, no máximo `decimals` casas depois da vírgula. */
export function formatMoneyTyping(raw: string, decimals = 2, allowNegative = false) {
  const { neg, int, dec } = pieces(raw, allowNegative);
  if (!int && dec === null) return neg ? "-" : "";
  const head = group(int || "0");
  return `${neg ? "-" : ""}${head}${dec === null ? "" : "," + dec.slice(0, decimals)}`;
}

/** Número a partir do texto do campo ("1.234,5" → 1234.5). NaN se vazio. */
export function parseMoney(text: string) {
  const s = text.replace(/[^\d,-]/g, "").replace(",", ".");
  return s === "" || s === "-" ? NaN : Number(s);
}

/** Texto final, ao sair do campo: sempre com as casas decimais ("10.000,00"). */
export function formatMoneyFinal(v: number, decimals = 2) {
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v);
}

/** Quantos dígitos (e vírgula) ficam antes do cursor: serve para recolocar o cursor depois de formatar. */
export const significantBefore = (text: string, caret: number) => text.slice(0, caret).replace(/[^\d,-]/g, "").length;

/** Posição do cursor no texto formatado que deixa `count` dígitos (e vírgula) antes dele. */
export function caretFor(formatted: string, count: number) {
  if (count <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/[\d,-]/.test(formatted[i])) seen++;
    if (seen === count) return i + 1;
  }
  return formatted.length;
}
