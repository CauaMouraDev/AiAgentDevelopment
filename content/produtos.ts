/**
 * Produtos de renda fixa exibidos em /investimentos.
 *
 * - PRODUTOS: guia educativo de cada tipo de produto (não contém taxas).
 * - OFERTAS: ofertas reais que a equipe da Monixing cadastra (CDB, LCI, LCA, debêntures, CRI, CRA...).
 *   Não existe fonte pública gratuita com as taxas dos bancos e corretoras, por isso elas são
 *   cadastradas aqui, sempre com a data de referência e a fonte. Nunca cadastre taxas estimadas.
 *
 * Tesouro Direto e poupança não precisam ser cadastrados: vêm ao vivo do Tesouro e do Banco Central.
 */

export type Indexer = "Selic" | "CDI" | "IPCA+" | "Prefixado" | "Poupança" | "IGP-M+";
export type ProductKind =
  | "Tesouro Direto"
  | "CDB"
  | "LCI"
  | "LCA"
  | "LC"
  | "Debênture"
  | "Debênture incentivada"
  | "CRI"
  | "CRA"
  | "Poupança";
export type TermBucket = "ate1" | "1a3" | "3a5" | "mais5";

export const TERM_BUCKETS: Array<{ id: TermBucket; label: string }> = [
  { id: "ate1", label: "Até 1 ano" },
  { id: "1a3", label: "1 a 3 anos" },
  { id: "3a5", label: "3 a 5 anos" },
  { id: "mais5", label: "Mais de 5 anos" },
];

export type ProductGuide = {
  kind: ProductKind;
  description: string;
  indexers: Indexer[];
  terms: TermBucket[];
  tax: string;
  guarantee: string;
  liquidity: string;
  risk: "Baixo" | "Baixo a médio" | "Médio" | "Médio a alto";
};

export const PRODUTOS: ProductGuide[] = [
  {
    kind: "Tesouro Direto",
    description: "Títulos públicos federais comprados direto do Tesouro Nacional. Selic para reserva; Prefixado e IPCA+ para objetivos com data.",
    indexers: ["Selic", "Prefixado", "IPCA+"],
    terms: ["ate1", "1a3", "3a5", "mais5"],
    tax: "IR regressivo (22,5% a 15%)",
    guarantee: "Governo federal (risco soberano)",
    liquidity: "Diária (D+1), a preço de mercado",
    risk: "Baixo",
  },
  {
    kind: "Poupança",
    description: "Aplicação mais simples do país. Rende 0,5% ao mês + TR quando a Selic está acima de 8,5% a.a.; abaixo disso, 70% da Selic + TR.",
    indexers: ["Poupança"],
    terms: ["ate1", "1a3", "3a5", "mais5"],
    tax: "Isenta para pessoa física",
    guarantee: "FGC até R$ 250 mil por CPF e instituição",
    liquidity: "Diária (rende no aniversário mensal)",
    risk: "Baixo",
  },
  {
    kind: "CDB",
    description: "Certificado de Depósito Bancário: você empresta para o banco. Bancos médios costumam pagar mais que os grandes.",
    indexers: ["CDI", "Prefixado", "IPCA+"],
    terms: ["ate1", "1a3", "3a5", "mais5"],
    tax: "IR regressivo (22,5% a 15%)",
    guarantee: "FGC até R$ 250 mil por CPF e instituição",
    liquidity: "Diária ou só no vencimento, conforme o título",
    risk: "Baixo a médio",
  },
  {
    kind: "LCI",
    description: "Letra de Crédito Imobiliário: financia o setor imobiliário. Por ser isenta, compare pela taxa equivalente de um CDB.",
    indexers: ["CDI", "Prefixado", "IPCA+"],
    terms: ["ate1", "1a3", "3a5"],
    tax: "Isenta para pessoa física se emitida e integralizada até 31/12/2026; emitida ou integralizada a partir de 1º/01/2027 paga 5% de IR na fonte (Lei 15.588/2026)",
    guarantee: "FGC até R$ 250 mil por CPF e instituição",
    liquidity: "Carência mínima de 12 meses (regra do CMN)",
    risk: "Baixo a médio",
  },
  {
    kind: "LCA",
    description: "Letra de Crédito do Agronegócio: igual à LCI, mas financia o agronegócio.",
    indexers: ["CDI", "Prefixado", "IPCA+"],
    terms: ["ate1", "1a3", "3a5"],
    tax: "Isenta para pessoa física se emitida e integralizada até 31/12/2026; emitida ou integralizada a partir de 1º/01/2027 paga 5% de IR na fonte (Lei 15.588/2026)",
    guarantee: "FGC até R$ 250 mil por CPF e instituição",
    liquidity: "Carência mínima de 9 meses (regra do CMN)",
    risk: "Baixo a médio",
  },
  {
    kind: "LC",
    description: "Letra de Câmbio: emitida por financeiras. Costuma pagar mais que CDBs de bancos grandes.",
    indexers: ["CDI", "Prefixado", "IPCA+"],
    terms: ["ate1", "1a3", "3a5"],
    tax: "IR regressivo (22,5% a 15%)",
    guarantee: "FGC até R$ 250 mil por CPF e instituição",
    liquidity: "Geralmente só no vencimento",
    risk: "Baixo a médio",
  },
  {
    kind: "Debênture",
    description: "Dívida emitida por empresas. Paga mais porque o risco é da empresa e não há FGC.",
    indexers: ["CDI", "IPCA+", "Prefixado"],
    terms: ["1a3", "3a5", "mais5"],
    tax: "IR regressivo (22,5% a 15%)",
    guarantee: "Sem FGC: depende da saúde da empresa",
    liquidity: "Mercado secundário, pode ser baixa",
    risk: "Médio a alto",
  },
  {
    kind: "Debênture incentivada",
    description: "Debêntures de projetos de infraestrutura (Lei 12.431). Isentas de IR, geralmente atreladas ao IPCA e longas.",
    indexers: ["IPCA+", "CDI"],
    terms: ["3a5", "mais5"],
    tax: "Isenta para pessoa física",
    guarantee: "Sem FGC: depende da saúde da empresa",
    liquidity: "Mercado secundário, pode ser baixa",
    risk: "Médio a alto",
  },
  {
    kind: "CRI",
    description: "Certificado de Recebíveis Imobiliários: dívidas do setor imobiliário securitizadas.",
    indexers: ["IPCA+", "CDI"],
    terms: ["3a5", "mais5"],
    tax: "Isento para pessoa física se emitido e integralizado até 31/12/2026; emitido ou integralizado a partir de 1º/01/2027 paga 5% de IR na fonte (Lei 15.588/2026)",
    guarantee: "Sem FGC: depende do devedor e das garantias do título",
    liquidity: "Baixa, geralmente até o vencimento",
    risk: "Médio a alto",
  },
  {
    kind: "CRA",
    description: "Certificado de Recebíveis do Agronegócio: como o CRI, mas lastreado no agronegócio.",
    indexers: ["IPCA+", "CDI"],
    terms: ["3a5", "mais5"],
    tax: "Isento para pessoa física se emitido e integralizado até 31/12/2026; emitido ou integralizado a partir de 1º/01/2027 paga 5% de IR na fonte (Lei 15.588/2026)",
    guarantee: "Sem FGC: depende do devedor e das garantias do título",
    liquidity: "Baixa, geralmente até o vencimento",
    risk: "Médio a alto",
  },
];

export type Oferta = {
  kind: Exclude<ProductKind, "Tesouro Direto" | "Poupança">;
  issuer: string; // emissor, ex.: "Banco XYZ"
  indexer: Exclude<Indexer, "Selic" | "Poupança" | "IGP-M+">;
  /** CDI: % do CDI (ex.: 110). Prefixado: % a.a. IPCA+: taxa real % a.a. acima do IPCA. */
  rate: number;
  maturity: string; // aaaa-mm-dd
  taxExempt: boolean;
  /** Data de emissão (aaaa-mm-dd). LCI, LCA, CRI, CRA e LIG emitidas ou integralizadas a partir de 2027-01-01 pagam 5% de IR (Lei 15.588/2026). */
  issueDate?: string;
  fgc: boolean;
  minimum: number; // aplicação mínima em R$
  liquidity: string; // ex.: "No vencimento", "Diária"
  rating?: string; // ex.: "AA (Fitch)" - recomendado para crédito privado
  referenceDate: string; // aaaa-mm-dd - quando a taxa foi consultada
  source: string; // ex.: "Plataforma da corretora X"
};

/**
 * Ofertas cadastradas pela equipe. Exemplo de preenchimento (copie, ajuste e descomente):
 *
 * {
 *   kind: "CDB", issuer: "Banco Exemplo", indexer: "CDI", rate: 110, maturity: "2028-12-01",
 *   taxExempt: false, fgc: true, minimum: 1000, liquidity: "No vencimento",
 *   referenceDate: "2026-12-02", source: "Plataforma da corretora X",
 * },
 */
export const OFERTAS: Oferta[] = [];
