/**
 * Agenda econômica de 2027 com datas oficiais.
 *
 * Copom (reuniões, atas e Relatório de Política Monetária): calendário do Banco Central
 * (bcb.gov.br, "BCB Calendar", ano 2027), conferido em 30/12/2026. A decisão sai no 2º dia de cada reunião.
 *
 * Tesouro Nacional: publicou o calendário de divulgações de 2027 em 21/12/2026 (RTN, Relatório Mensal da Dívida e outros).
 * As datas desse documento não foram conferidas aqui; o site aponta para a notícia oficial em vez de copiar datas.
 * O BCB e o Tesouro avisam que as datas podem mudar ao longo do ano.
 */
export type AgendaItem = { start: string; end?: string; title: string; kind: "copom" | "ata" | "rpm" };

export const COPOM_2027: AgendaItem[] = [
  { start: "2027-01-26", end: "2027-01-27", title: "Reunião do Copom", kind: "copom" },
  { start: "2027-02-02", title: "Ata do Copom", kind: "ata" },
  { start: "2027-03-16", end: "2027-03-17", title: "Reunião do Copom", kind: "copom" },
  { start: "2027-03-23", title: "Ata do Copom", kind: "ata" },
  { start: "2027-03-25", title: "Relatório de Política Monetária (1º tri)", kind: "rpm" },
  { start: "2027-04-27", end: "2027-04-28", title: "Reunião do Copom", kind: "copom" },
  { start: "2027-05-04", title: "Ata do Copom", kind: "ata" },
  { start: "2027-06-15", end: "2027-06-16", title: "Reunião do Copom", kind: "copom" },
  { start: "2027-06-22", title: "Ata do Copom", kind: "ata" },
  { start: "2027-06-24", title: "Relatório de Política Monetária (2º tri)", kind: "rpm" },
  { start: "2027-08-03", end: "2027-08-04", title: "Reunião do Copom", kind: "copom" },
  { start: "2027-08-10", title: "Ata do Copom", kind: "ata" },
  { start: "2027-09-21", end: "2027-09-22", title: "Reunião do Copom", kind: "copom" },
  { start: "2027-09-28", title: "Ata do Copom", kind: "ata" },
  { start: "2027-09-30", title: "Relatório de Política Monetária (3º tri)", kind: "rpm" },
  { start: "2027-10-26", end: "2027-10-27", title: "Reunião do Copom", kind: "copom" },
  { start: "2027-11-03", title: "Ata do Copom", kind: "ata" },
  { start: "2027-12-07", end: "2027-12-08", title: "Reunião do Copom", kind: "copom" },
  { start: "2027-12-14", title: "Ata do Copom", kind: "ata" },
  { start: "2027-12-16", title: "Relatório de Política Monetária (4º tri)", kind: "rpm" },
];

export const AGENDA_SOURCES = {
  copom: { label: "Banco Central do Brasil, calendário do Copom", url: "https://www.bcb.gov.br/en/about/bcb-calendar?agenda=Reuni%C3%B5es+do+Copom%2CRelat%C3%B3rio+de+Pol%C3%ADtica+Monet%C3%A1ria%2CAtas+e+Comunicados+do+Copom&tituloAgenda=Copom+meetings+Calendar" },
  tesouro: { label: "Tesouro Nacional, calendário de divulgações de 2027 (publicado em 21/12/2026)", url: "https://www.gov.br/tesouronacional/pt-br/noticias/tesouro-publica-calendario-de-divulgacoes-de-2027" },
  conferidoEm: "30/12/2026",
} as const;
