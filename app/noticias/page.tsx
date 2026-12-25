import type { Metadata } from "next";
import { NewsBrowser, NewsCard } from "@/components/NewsBrowser";
import { fmtDateTime } from "@/lib/format";
import { getNews, pickHeadlines } from "@/lib/news";
import { PageCinema } from "@/components/fx/PageCinema";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Notícias do mercado",
  description: "As principais notícias de economia, juros, bolsa, FIIs e cripto do InfoMoney, Bloomberg Línea e Google News.",
};

export default async function NoticiasPage() {
  const news = await getNews();
  const headlines = pickHeadlines(news.items, 7);
  const ids = new Set(headlines.map((h) => h.id));

  return (
    <>
      <section className="page-head fx-head scene-head">
        <PageCinema name="noticias-globo" />
        <div className="container">
          <span className="eyebrow">Notícias</span>
          <h1>O que está mexendo com o mercado</h1>
          <p className="lead">
            As principais manchetes de economia e investimentos do InfoMoney, da Bloomberg Línea e do Google News,
            atualizadas a cada poucos minutos. Clique para ler a matéria completa no site original.
          </p>
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          {news.failedSources.length > 0 && (
            <p className="notice" style={{ marginBottom: 16 }}>Fonte indisponível no momento: {news.failedSources.join(", ")}.</p>
          )}
          {headlines.length > 0 ? (
            <>
              <h2>Destaques</h2>
              <div className="news-headlines">
                {headlines.map((n, i) => <NewsCard key={n.id} n={n} featured={i === 0} />)}
              </div>
            </>
          ) : (
            <p className="notice">As notícias estão indisponíveis no momento. Tente novamente em alguns minutos.</p>
          )}
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <h2>Todas as notícias</h2>
          <NewsBrowser items={news.items.filter((n) => !ids.has(n.id))} />
          <p className="dim" style={{ marginTop: 20 }}>
            Atualizado em {fmtDateTime(news.fetchedAt)}. Títulos e resumos pertencem aos respectivos veículos; a Monixing
            apenas organiza os links. Notícia não é recomendação de investimento.
          </p>
        </div>
      </section>
    </>
  );
}
