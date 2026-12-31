import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Markdown } from "@/components/Markdown";
import { NewsletterForm } from "@/components/NewsletterForm";
import { Seta } from "@/components/brand/Icons";
import { fmtDateTime } from "@/lib/format";
import { getNews, pickHeadlines } from "@/lib/news";
import { getDailyNewsletter, type Newsletter } from "@/lib/newsletter";
import { PageCinema } from "@/components/fx/PageCinema";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const metadata: Metadata = {
  title: "Monixing Daily - newsletter diária",
  description: "Edição diária completa: números do mercado e todas as notícias de economia, juros, câmbio, bolsa, FIIs e cripto, com links para as fontes.",
};

/** A edição é gerada pela IA na primeira leitura do dia: carrega à parte para não segurar o resto da página. */
async function Edition() {
  const edition: Newsletter | null = await getDailyNewsletter().catch((err) => {
    console.error("Newsletter unavailable", err);
    return null;
  });
  return edition ? (
              <article className="card">
                <p className="dim">Edição de {edition.date.split("-").reverse().join("/")} · gerada em {fmtDateTime(edition.generatedAt)}</p>
                <Markdown>{edition.markdown}</Markdown>
                {edition.sources.length > 0 && (
                  <>
                    <h2 className="h3" style={{ marginTop: 24 }}>Notícias citadas</h2>
                    <ul className="dim" style={{ paddingLeft: "1.2em" }}>
                      {edition.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}
                    </ul>
                  </>
                )}
              </article>
            ) : (
              <p className="notice">A edição de hoje ainda não está disponível. Enquanto isso, veja as manchetes ao lado.</p>
            );
}

export default async function NewsletterPage() {
  const news = await getNews().catch(() => null);
  const headlines = news ? pickHeadlines(news.items, 10) : [];

  return (
    <>
      <section className="page-head fx-head scene-head">
        <PageCinema name="edicao-envelope" />
        <div className="container">
          <span className="eyebrow">Newsletter diária</span>
          <h1>Monixing Daily</h1>
          <p className="lead" style={{ marginBottom: 24 }}>
            Todo dia útil, uma edição completa: painel de números do mercado, economia e contas públicas, juros e renda fixa, câmbio e cenário internacional, bolsa e empresas, FIIs, cripto, o que acompanhar e um conceito financeiro. Gerada por inteligência artificial (FinAgent AI) com
            dados de fontes públicas e as maiores notícias do InfoMoney, da Bloomberg Línea e do Google News, sempre com link para a fonte. O conceito do dia e suas contas são do próprio site, com as fórmulas das nossas ferramentas.
          </p>
          <NewsletterForm readHref="#edicao" headlines={headlines.slice(0, 3).map((h) => ({ title: h.title, publisher: h.publisher }))} />
        </div>
      </section>
      <section className="section-tight">
        <div className="container newsletter-layout" id="edicao">
          <div>
            <Suspense fallback={<p className="notice" role="status">Preparando a edição de hoje. A primeira leitura do dia pode levar alguns segundos.</p>}>
              <Edition />
            </Suspense>
          </div>
          <aside className="card">
            <span className="eyebrow">Ao vivo</span>
            <h2 className="h3">Manchetes de hoje</h2>
            {headlines.length > 0 ? (
              <ul className="headline-list">
                {headlines.map((n) => (
                  <li key={n.id}>
                    <a href={n.link} target="_blank" rel="noopener noreferrer">{n.title}</a>
                    <div className="dim">{n.publisher} · {n.topic}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Notícias indisponíveis no momento.</p>
            )}
            <Link href="/noticias" style={{ display: "inline-block", marginTop: 12 }}>Ver todas as notícias <Seta /></Link>
          </aside>
        </div>
      </section>
    </>
  );
}
