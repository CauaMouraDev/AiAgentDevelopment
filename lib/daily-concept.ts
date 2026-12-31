import { approxBusinessDays, cagr, cdiGross, futureValue, irRate, monthlyToAnnual, netYield, presentValue, realRate } from "./finance";
import { fmtBRL, fmtPct } from "./format";

/** Taxas anuais em fração (0,1365 = 13,65%); null quando a fonte não respondeu. */
export type ConceptRates = { cdi: number | null; ipca: number | null };
export type Concept = { id: string; words: RegExp; text: (r: ConceptRates) => string | null };

const pct = (v: number, signed = false) => fmtPct(v * 100, signed);

/**
 * "Conceito do dia" da newsletter. O texto é escrito e revisado por nós e toda conta sai do núcleo financeiro
 * testado do site: a IA não participa desta seção. Quem depende de uma taxa que faltou devolve null.
 */
export const CONCEPTS: Concept[] = [
  {
    id: "ir-regressivo",
    words: /renda fixa|\bcdb\b|tesouro|imposto de renda/i,
    text: ({ cdi }) => {
      if (cdi === null) return null;
      const line = (days: number) => {
        const y = netYield(10_000 * cdiGross(cdi, 1, approxBusinessDays(days)), days);
        return `- **${days} dias:** rendimento bruto de ${fmtBRL(y.gross)}, IR de ${pct(irRate(days))} (${fmtBRL(y.ir)}) e ${fmtBRL(y.net)} líquidos.`;
      };
      return `### Imposto de renda regressivo

Em aplicações como CDB e Tesouro Direto, o imposto incide só sobre o rendimento, e a alíquota cai com o tempo: 22,5% até 180 dias, 20% de 181 a 360, 17,5% de 361 a 720 e 15% acima de 720 dias.

Exemplo com R$ 10.000 a 100% do CDI, supondo o CDI parado em ${pct(cdi)} ao ano:

${line(180)}
${line(721)}

Para comparar duas aplicações, use o mesmo prazo e compare sempre líquido com líquido.`;
    },
  },
  {
    id: "juro-real",
    words: /infla[çc][ãa]o|\bipca\b|poder de compra/i,
    text: ({ cdi, ipca }) => {
      if (cdi === null || ipca === null) return null;
      return `### Juro real

É o que sobra do rendimento depois de descontar a inflação, ou seja, quanto o seu poder de compra cresceu. A conta certa divide, não subtrai.

Exemplo: um rendimento de ${pct(cdi)} ao ano, igual ao CDI de hoje, com inflação de ${pct(ipca)}, igual ao IPCA de 12 meses, dá um juro real de **${pct(realRate(cdi, ipca))}** ao ano, antes do imposto. Subtrair as duas taxas daria ${pct(cdi - ipca)}, um pouco acima do valor correto.

O exemplo junta o CDI de hoje com a inflação que já passou; a dos próximos meses pode ser diferente.`;
    },
  },
  {
    id: "juros-compostos",
    words: /juros|selic|copom/i,
    text: () => `### Juros compostos

Nos juros compostos, o rendimento de cada mês entra na conta do mês seguinte. Por isso uma taxa mensal não vira anual multiplicando por 12.

Exemplo: 1% ao mês equivale a **${pct(monthlyToAnnual(0.01))}** ao ano, e não a 12%. Com R$ 1.000 a essa taxa, sem impostos, o saldo é de ${fmtBRL(futureValue(1000, 0.01, 12))} em um ano e de ${fmtBRL(futureValue(1000, 0.01, 120))} em dez anos.

A mesma força trabalha contra quem deve: no rotativo do cartão, são os juros da dívida que rendem juros.`,
  },
  {
    id: "marcacao-a-mercado",
    words: /prefixad|juros futuros|t[íi]tulos p[úu]blicos|tesouro/i,
    text: () => {
      const a = presentValue(1000, 0.12, 5), b = presentValue(1000, 0.13, 5);
      return `### Marcação a mercado

O preço de um título prefixado anda na direção contrária da taxa: quando os juros sobem, o título que já existe passa a valer menos.

Exemplo: um título paga R$ 1.000 daqui a 5 anos. Com taxa de 12% ao ano, ele custa ${fmtBRL(a)} hoje. Se a taxa subir para 13%, o preço cai para ${fmtBRL(b)}, uma variação de **${pct(b / a - 1)}**.

Quem leva o título até o vencimento recebe os R$ 1.000 combinados. A oscilação só vira perda ou ganho para quem vende antes.`;
    },
  },
  {
    id: "queda-e-recuperacao",
    words: /ibovespa|bolsa|a[çc][õo]es|wall street/i,
    text: () => `### Queda e recuperação

Uma alta do mesmo tamanho não desfaz uma queda, porque ela é calculada sobre um valor menor.

Exemplo: R$ 1.000 que caem 20% viram ${fmtBRL(1000 * 0.8)}. Se depois subirem 20%, chegam a ${fmtBRL(1000 * 0.8 * 1.2)}. Para voltar aos R$ 1.000, a alta precisa ser de **${pct(1 / 0.8 - 1)}**.

Quanto maior a queda, maior a diferença: depois de cair 50%, é preciso subir ${pct(1 / 0.5 - 1)}.`,
  },
  {
    id: "retorno-anualizado",
    words: /ranking|no ano|em 20\d\d|rentabilidade/i,
    text: () => `### Retorno anualizado

Para comparar investimentos de prazos diferentes, transforme o ganho total em uma taxa por ano. Dividir pelo número de anos exagera o resultado.

Exemplo: R$ 10.000 que viram R$ 15.000 em 4 anos renderam 50% no total. Dividir por 4 daria 12,5% ao ano, mas a taxa correta é **${pct(cagr(15_000, 10_000, 4))}** ao ano, porque o rendimento se acumula.

O retorno passado serve para comparar, não para prever o próximo ano.`,
  },
  {
    id: "retorno-em-reais",
    words: /d[óo]lar|c[âa]mbio|exterior|\bfed\b/i,
    text: () => `### Investir em dólar: dois retornos em um

Quem investe no exterior depende de duas coisas: do ativo e do câmbio. As variações se multiplicam, em vez de se somarem.

Exemplo: um ativo sobe 10% em dólar no mesmo período em que o dólar cai 8% em relação ao real. Em reais, o resultado é de **${pct(1.1 * 0.92 - 1, true)}**. Se o dólar tivesse subido 8%, seria de ${pct(1.1 * 1.08 - 1, true)}.

O câmbio pode aumentar o ganho ou apagar boa parte dele.`,
  },
  {
    id: "dividend-yield",
    words: /\bfiis?\b|fundos? imobili[áa]rios?|dividendo|\bifix\b/i,
    text: () => `### Dividend yield

O dividend yield mostra quanto um fundo ou uma ação distribuiu em 12 meses em relação ao preço.

Exemplo: uma cota de R$ 100 que distribuiu R$ 0,80 por mês pagou ${fmtBRL(0.8 * 12)} em um ano, um yield de **${pct((0.8 * 12) / 100)}**. Se o preço cair para R$ 80 e nada mais mudar, o yield sobe para ${pct((0.8 * 12) / 80)}.

Por isso um yield alto pode ser só sinal de que o preço caiu. Vale conferir se a distribuição tende a continuar.`,
  },
  {
    id: "tamanho-da-posicao",
    words: /bitcoin|cripto|ethereum/i,
    text: () => `### Tamanho da posição

O risco de um ativo na sua vida depende do quanto ele oscila e do quanto ele pesa na carteira.

Exemplo: em uma carteira de R$ 20.000, um ativo que cai 50% tira ${fmtBRL(20_000 * 0.05 * 0.5)} se pesar 5%, uma perda de **${pct(0.05 * 0.5)}** no total. Com peso de 40%, a mesma queda tira ${fmtBRL(20_000 * 0.4 * 0.5)}, ou ${pct(0.4 * 0.5)} da carteira.

Definir o peso antes de comprar ajuda a limitar o estrago de um ativo muito volátil.`,
  },
];

/** Escolhe entre os conceitos ligados às notícias do dia, variando a cada data; é sempre o mesmo para a mesma edição. */
export function dailyConcept(date: string, news: string, rates: ConceptRates): string {
  const ready = CONCEPTS.map((c) => ({ c, text: c.text(rates) })).filter((x): x is { c: Concept; text: string } => x.text !== null);
  const related = ready.filter((x) => x.c.words.test(news));
  const pool = related.length ? related : ready;
  const day = Math.floor(Date.parse(`${date}T12:00:00Z`) / 86_400_000);
  return pool[day % pool.length].text;
}

export const CONCEPT_NOTE = "_Exemplos hipotéticos, calculados pelo site com as mesmas fórmulas das ferramentas da Monixing._";
export const DISCLAIMER =
  "_Notícias resumidas por IA a partir de fontes públicas. Conteúdo educacional: não constitui recomendação de investimento._";

/** Tira do texto da IA qualquer "Conceito do dia" ou aviso final e põe os do site no lugar. */
export function closeEdition(body: string, concept: string): string {
  const news = body
    .replace(/^#{1,4}\s*\**\s*conceito do dia[\s\S]*$/im, "")
    .replace(/^_?\s*conte[úu]do educacional.*$/gim, "")
    .trimEnd();
  return `${news}\n\n## Conceito do dia\n\n${concept}\n\n${CONCEPT_NOTE}\n\n${DISCLAIMER}`;
}
