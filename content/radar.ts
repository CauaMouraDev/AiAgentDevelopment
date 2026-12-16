/**
 * Radar Monixing: lista de ativos acompanhados no site e na newsletter.
 * A equipe da consultoria edita esta lista. As cotações são buscadas ao vivo -
 * nenhum preço ou indicador fica gravado aqui.
 *
 * Importante: a presença de um ativo no radar significa "acompanhamos e estudamos",
 * não "recomendamos comprar".
 */
export const RADAR = {
  acoes: [
    { ticker: "PETR4", setor: "Petróleo e gás" },
    { ticker: "VALE3", setor: "Mineração" },
    { ticker: "ITUB4", setor: "Bancos" },
    { ticker: "BBAS3", setor: "Bancos" },
    { ticker: "WEGE3", setor: "Bens de capital" },
    { ticker: "TAEE11", setor: "Energia elétrica" },
  ],
  fiis: [
    { ticker: "HGLG11", segmento: "Logística" },
    { ticker: "KNRI11", segmento: "Híbrido (lajes e galpões)" },
    { ticker: "XPML11", segmento: "Shoppings" },
    { ticker: "MXRF11", segmento: "Papel (recebíveis)" },
    { ticker: "VISC11", segmento: "Shoppings" },
  ],
  cripto: [
    { id: "bitcoin", nome: "Bitcoin", simbolo: "BTC" },
    { id: "ethereum", nome: "Ethereum", simbolo: "ETH" },
    { id: "solana", nome: "Solana", simbolo: "SOL" },
  ],
  /**
   * Estruturas de renda fixa comparadas com o CDI/IPCA ao vivo do Banco Central.
   * São estruturas comuns de mercado para fins de comparação - as taxas reais variam por emissor e prazo.
   */
  rendaFixa: [
    { nome: "Tesouro Selic", tipo: "pos_cdi", taxa: 1.0, isento: false, nota: "Selic efetiva (≈ CDI) + prêmio do título mais curto; liquidez diária, risco soberano" },
    { nome: "CDB 100% do CDI", tipo: "pos_cdi", taxa: 1.0, isento: false, nota: "Coberto pelo FGC até R$ 250 mil" },
    { nome: "CDB 110% do CDI", tipo: "pos_cdi", taxa: 1.1, isento: false, nota: "Comum em bancos médios; mais risco de crédito" },
    { nome: "LCI/LCA 90% do CDI", tipo: "pos_cdi", taxa: 0.9, isento: true, nota: "Emitida até 31/12/2026: isenta de IR para pessoa física até o vencimento; FGC" },
    { nome: "LCI/LCA 90% do CDI (emitida em 2027)", tipo: "pos_cdi", taxa: 0.9, isento: true, ir: 0.05, nota: "Emitida a partir de 1º/01/2027: IR de 5% na fonte (Lei 15.588/2026); FGC" },
  ],
} as const;
