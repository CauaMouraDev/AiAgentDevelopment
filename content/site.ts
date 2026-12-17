const env = (v: string | undefined) => (v ?? "").trim(); // acesso estático: o Next embute NEXT_PUBLIC_* também no navegador

/**
 * Canais de contato exibidos no botão "Prefere falar com uma pessoa?" e no rodapé.
 * Preencha pelas variáveis de ambiente da Vercel: NEXT_PUBLIC_CONTATO_WHATSAPP (só números, com DDI e DDD, ex.: 5511999999999),
 * NEXT_PUBLIC_CONTATO_EMAIL e NEXT_PUBLIC_CONTATO_INSTAGRAM (link completo). Vazio = o canal não aparece.
 */
export const SITE = {
  whatsapp: env(process.env.NEXT_PUBLIC_CONTATO_WHATSAPP).replace(/\D/g, ""),
  email: env(process.env.NEXT_PUBLIC_CONTATO_EMAIL),
  instagram: env(process.env.NEXT_PUBLIC_CONTATO_INSTAGRAM),
};

/**
 * Dados legais do responsável pelo site. Aparecem no rodapé e nas páginas de Privacidade, Termos e Reembolso
 * (a LGPD exige identificar o controlador e um canal de contato; o CDC e o Decreto 7.962/2013 exigem identificar
 * o fornecedor de serviços vendidos pela internet). Campos vazios aparecem como "(a informar)".
 *
 * Preencha pelas variáveis de ambiente da Vercel (Settings → Environment Variables), sem mexer no código:
 * NEXT_PUBLIC_LEGAL_TIPO ("pf" para pessoa física, "pj" para empresa), NEXT_PUBLIC_LEGAL_RAZAO_SOCIAL (razão social ou,
 * se pessoa física, nome completo), NEXT_PUBLIC_LEGAL_CNPJ, NEXT_PUBLIC_LEGAL_ENDERECO, NEXT_PUBLIC_LEGAL_EMAIL,
 * NEXT_PUBLIC_LEGAL_ENCARREGADO_NOME, NEXT_PUBLIC_LEGAL_ENCARREGADO_EMAIL, NEXT_PUBLIC_LEGAL_REGISTRO_CVM, NEXT_PUBLIC_LEGAL_FORO.
 * As NEXT_PUBLIC_* entram no build: depois de mudar, faça um novo deploy.
 *
 * Pessoa física: o site não mostra CPF; o endereço é opcional (vazio = a linha some); sem encarregado, o e-mail de
 * contato vira o canal de comunicação com o titular (agente de pequeno porte, Resolução CD/ANPD nº 2/2022, art. 11).
 * Nunca preencha com dados fictícios.
 */
const tipo = env(process.env.NEXT_PUBLIC_LEGAL_TIPO).toLowerCase();

export const LEGAL = {
  /** "pf" = pessoa física; "pj" = empresa; vazio = ainda não definido (mostra os campos de empresa como pendentes). */
  tipo: (tipo === "pf" || tipo === "pj" ? tipo : "") as "pf" | "pj" | "",
  razaoSocial: env(process.env.NEXT_PUBLIC_LEGAL_RAZAO_SOCIAL), // razão social ou, se pessoa física, nome completo
  cnpj: env(process.env.NEXT_PUBLIC_LEGAL_CNPJ),
  endereco: env(process.env.NEXT_PUBLIC_LEGAL_ENDERECO), // endereço completo (sede, se empresa)
  emailContato: env(process.env.NEXT_PUBLIC_LEGAL_EMAIL), // canal geral de atendimento
  encarregadoNome: env(process.env.NEXT_PUBLIC_LEGAL_ENCARREGADO_NOME), // Encarregado (DPO), art. 41 da LGPD
  encarregadoEmail: env(process.env.NEXT_PUBLIC_LEGAL_ENCARREGADO_EMAIL),
  /** Registro na CVM, se a empresa ou o consultor responsável forem autorizados (Resolução CVM 19/2021). Vazio se não houver. */
  registroCvm: env(process.env.NEXT_PUBLIC_LEGAL_REGISTRO_CVM),
  foro: env(process.env.NEXT_PUBLIC_LEGAL_FORO), // ex.: "São Paulo/SP"
  /** Data da última atualização dos documentos legais (dd/mm/aaaa). */
  atualizadoEm: "17/12/2026",
};

/** Site mantido por pessoa física (sem CNPJ). */
export const isPF = LEGAL.tipo === "pf";

/** Valor preenchido ou marcação visível de pendência. */
export const legalValue = (v: string) => v || "(a informar)";

/** E-mail para pedidos de titulares: o do encarregado ou, sem ele, o de contato. */
export const privacyEmail = LEGAL.encarregadoEmail || LEGAL.emailContato;
