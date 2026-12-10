/** Dados de contato exibidos no site. Preencha com os canais reais da Monixing. */
export const SITE = {
  whatsapp: "", // ex.: "5511999999999"
  email: "", // ex.: "contato@monixing.com.br"
  instagram: "", // ex.: "https://instagram.com/monixing"
};

/**
 * Dados legais da empresa. OBRIGATÓRIO preencher antes de divulgar o site:
 * aparecem no rodapé e nas páginas de Privacidade, Termos e Reembolso
 * (Código de Defesa do Consumidor, Decreto 7.962/2013 e LGPD exigem a identificação do fornecedor
 * e do controlador dos dados). Campos vazios aparecem como "(a informar)".
 */
export const LEGAL = {
  razaoSocial: "", // ex.: "Monixing Consultoria Ltda."
  cnpj: "", // ex.: "00.000.000/0001-00"
  endereco: "", // endereço completo da sede
  emailContato: "", // canal geral de atendimento
  encarregadoNome: "", // Encarregado pelo tratamento de dados pessoais (DPO), art. 41 da LGPD
  encarregadoEmail: "", // ex.: "privacidade@monixing.com.br"
  /** Registro na CVM, se a empresa ou o consultor responsável forem autorizados (Resolução CVM 19/2021). Deixe vazio se não houver. */
  registroCvm: "",
  foro: "", // cidade/UF do foro, ex.: "São Paulo/SP"
  /** Data da última atualização dos documentos legais (dd/mm/aaaa). */
  atualizadoEm: "10/12/2026",
};

/** Valor preenchido ou marcação visível de pendência. */
export const legalValue = (v: string) => v || "(a informar)";
