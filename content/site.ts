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
const env = (v: string | undefined) => (v ?? "").trim(); // acesso estático: o Next embute NEXT_PUBLIC_* também no navegador

/**
 * Preencha pelas variáveis de ambiente da Vercel (Settings → Environment Variables), sem mexer no código:
 * NEXT_PUBLIC_LEGAL_RAZAO_SOCIAL, NEXT_PUBLIC_LEGAL_CNPJ, NEXT_PUBLIC_LEGAL_ENDERECO, NEXT_PUBLIC_LEGAL_EMAIL,
 * NEXT_PUBLIC_LEGAL_ENCARREGADO_NOME, NEXT_PUBLIC_LEGAL_ENCARREGADO_EMAIL, NEXT_PUBLIC_LEGAL_REGISTRO_CVM, NEXT_PUBLIC_LEGAL_FORO.
 * Nunca preencha com dados fictícios: campo vazio aparece como "(a informar)" nas páginas legais.
 */
export const LEGAL = {
  razaoSocial: env(process.env.NEXT_PUBLIC_LEGAL_RAZAO_SOCIAL),
  cnpj: env(process.env.NEXT_PUBLIC_LEGAL_CNPJ),
  endereco: env(process.env.NEXT_PUBLIC_LEGAL_ENDERECO), // endereço completo da sede
  emailContato: env(process.env.NEXT_PUBLIC_LEGAL_EMAIL), // canal geral de atendimento
  encarregadoNome: env(process.env.NEXT_PUBLIC_LEGAL_ENCARREGADO_NOME), // Encarregado (DPO), art. 41 da LGPD
  encarregadoEmail: env(process.env.NEXT_PUBLIC_LEGAL_ENCARREGADO_EMAIL),
  /** Registro na CVM, se a empresa ou o consultor responsável forem autorizados (Resolução CVM 19/2021). Vazio se não houver. */
  registroCvm: env(process.env.NEXT_PUBLIC_LEGAL_REGISTRO_CVM),
  foro: env(process.env.NEXT_PUBLIC_LEGAL_FORO), // ex.: "São Paulo/SP"
  /** Data da última atualização dos documentos legais (dd/mm/aaaa). */
  atualizadoEm: "15/12/2026",
};

/** Valor preenchido ou marcação visível de pendência. */
export const legalValue = (v: string) => v || "(a informar)";
