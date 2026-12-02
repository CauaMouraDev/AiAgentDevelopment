/** Tipos e constantes de notícias compartilhados entre servidor e navegador. */

export type NewsSource = "InfoMoney" | "Bloomberg Línea" | "Google News";

export const NEWS_TOPICS = [
  "Juros e inflação",
  "Bolsa e empresas",
  "Fundos imobiliários",
  "Cripto",
  "Câmbio e internacional",
  "Economia",
] as const;
export type NewsTopic = (typeof NEWS_TOPICS)[number];

export type NewsItem = {
  id: string;
  title: string;
  link: string;
  source: NewsSource;
  publisher: string; // veículo original (no Google News, o jornal que publicou)
  publishedAt: string; // ISO
  summary: string;
  topic: NewsTopic;
  /** Posição no feed de origem (ordem editorial / relevância da fonte) */
  rank: number;
  /** Bateu em alguma palavra-chave de mercado financeiro */
  relevant: boolean;
};
