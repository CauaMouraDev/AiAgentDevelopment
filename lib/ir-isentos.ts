/**
 * IR de 5% sobre títulos que eram isentos (Lei 15.588/2026, originada do PL 6.155/2026).
 *
 * Lei de 15/12/2026, sancionada sem vetos e publicada no Diário Oficial em 16/12/2026. Para pessoa física:
 * - LCI, LCA, CRI, CRA e LIG emitidos ou integralizados a partir de 1º/01/2027 pagam 5% de IR na fonte sobre o rendimento, em qualquer prazo;
 * - os emitidos e integralizados até 31/12/2026 seguem isentos até o vencimento, inclusive se vendidos no mercado secundário;
 * - debêntures incentivadas, poupança, LCD, CPR, CDCA e letra hipotecária continuam isentas;
 * - FIIs e Fiagros pagam 5% sobre o que ganham com esses títulos novos; os rendimentos distribuídos
 *   ao cotista pessoa física seguem isentos nas regras atuais.
 * Fontes: Planalto (resenha de dezembro de 2026: Lei 15.588, de 15.12.2026, DOU de 16/12/2026), Senado (legis.senado.leg.br), Seu Dinheiro (11/12/2026) e Capital Aberto (14/12/2026).
 * A Receita Federal ainda vai regulamentar quem retém o imposto e em que momento.
 */

export const IR5 = 0.05;
export const IR5_LEI = "Lei 15.588/2026";
/** Primeiro dia em que uma emissão nova paga 5%. */
export const IR5_INICIO = "2027-01-01";

/** Tipos que deixam de ser isentos nas emissões novas. */
export const IR5_TIPOS = ["LCI", "LCA", "CRI", "CRA", "LIG"] as const;

/** Uma linha, para rodapés e dicas. */
export const IR5_CURTO = "LCI, LCA, CRI, CRA e LIG emitidas ou integralizadas a partir de 1º/01/2027 pagam 5% de IR (Lei 15.588/2026); as emitidas e integralizadas até 31/12/2026 seguem isentas";

/** Explicação completa, para glossário, guias e o FinAgent. */
export const IR5_LONGO =
  "A Lei 15.588/2026, publicada em 16/12/2026, cria IR de 5% na fonte, em qualquer prazo, sobre o rendimento de LCI, LCA, CRI, CRA e LIG emitidas ou integralizadas a partir de 1º/01/2027. " +
  "Os títulos emitidos e integralizados até 31/12/2026 continuam isentos até o vencimento, mesmo se vendidos no mercado secundário. " +
  "Debêntures incentivadas e poupança seguem isentas.";

/** Efeito nos fundos imobiliários e Fiagros. */
export const IR5_FII =
  "Pela Lei 15.588/2026, FIIs e Fiagros pagam 5% sobre o que ganham com LCI, LCA, CRI, CRA e LIG emitidos ou integralizados a partir de 2027, o que reduz um pouco a renda dos fundos de papel; os rendimentos distribuídos ao cotista pessoa física seguem isentos nas regras atuais.";

const isoDay = (d: Date) => new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 10); // dia em Brasília

/** A lei já vale para quem compra hoje uma emissão nova? (a partir de 1º/01/2027) */
export const ir5EmVigor = (today = new Date()) => isoDay(today) >= IR5_INICIO;

/** O tipo de título é dos que passam a pagar 5% (aceita "LCI", "lca", "LCI/LCA"...). */
export const ir5Alcanca = (kind: string) => /\b(LCI|LCA|CRI|CRA|LIG)\b/i.test(kind);

/**
 * Alíquota de um título "isento" pela data de emissão (ou da aplicação, quando é compra na emissão).
 * Sem data, usa hoje: uma compra nova hoje é uma emissão de hoje.
 */
export function ir5Rate(issueDate?: string | null, today = new Date()) {
  const d = issueDate ? issueDate.slice(0, 10) : isoDay(today);
  return d >= IR5_INICIO ? IR5 : 0;
}

/** % do CDI que uma emissão nova (5% de IR) precisa pagar para render o mesmo líquido que uma antiga isenta. */
export const ir5Equivalente = (pctIsenta: number) => pctIsenta / (1 - IR5);
