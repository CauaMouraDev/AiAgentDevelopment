import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

const ROUTES: Array<[string, MetadataRoute.Sitemap[number]["changeFrequency"], number]> = [
  ["", "hourly", 1], ["/ferramentas", "weekly", 0.9], ["/gestao", "weekly", 0.9], ["/carteira", "weekly", 0.9], ["/investimentos", "daily", 0.9],
  ["/oportunidades", "hourly", 0.8], ["/noticias", "hourly", 0.8], ["/indicadores", "monthly", 0.8], ["/agente", "monthly", 0.7],
  ["/newsletter", "daily", 0.6], ["/privacidade", "yearly", 0.3], ["/termos", "yearly", 0.3], ["/metodologia", "monthly", 0.5], ["/auditoria", "monthly", 0.4], ["/reembolso", "yearly", 0.3],
];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map(([path, changeFrequency, priority]) => ({ url: `${SITE_URL}${path}`, changeFrequency, priority }));
}
