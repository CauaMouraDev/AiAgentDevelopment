import Link from "next/link";
import { MarketDashboard } from "@/components/MarketDashboard";
import { NewsCard } from "@/components/NewsBrowser";
import { getNews, pickHeadlines } from "@/lib/news";
import { NewsletterForm } from "@/components/NewsletterForm";
import { SITE } from "@/content/site";
import { PocketCard } from "@/components/brand/PocketCard";
import { Candles, Flare, Gear } from "@/components/brand/Decor";
import { HeroBeams } from "@/components/brand/HeroBeams";
import { MarketMap } from "@/components/MarketMap";

export const revalidate = 60;

const SERVICES = [
  {
    icon: "◧",
    title: "Monte sua carteira",
    text: "Descubra seu perfil, defina objetivos e veja uma alocação de referência entre renda fixa, ações, FIIs, exterior e cripto.",
    href: "/carteira",
  },
  {
    icon: "◎",
    title: "Produtos de investimento",
    text: "Tesouro, CDB, LCI, LCA, debêntures, ações, FIIs, ETFs e criptos com filtros por indexador e prazo.",
    href: "/investimentos",
  },
  {
    icon: "∑",
    title: "Aprenda os indicadores",
    text: "P/L, P/VP, Dividend Yield, ROE, vacância, CDI, IPCA... cada indicador explicado com fórmula e exemplo.",
    href: "/indicadores",
  },
  {
    icon: "✉",
    title: "Monixing Daily",
    text: "Newsletter diária com juros, bolsa, FIIs, cripto e um conceito do dia, gerada por IA com dados de fontes públicas.",
    href: "/newsletter",
  },
];

export default async function Home() {
  const news = await getNews().catch(() => null);
  const headlines = news ? pickHeadlines(news.items, 6) : [];
  const contact = [
    SITE.whatsapp && { label: "WhatsApp", href: `https://wa.me/${SITE.whatsapp}` },
    SITE.email && { label: "E-mail", href: `mailto:${SITE.email}` },
    SITE.instagram && { label: "Instagram", href: SITE.instagram },
  ].filter(Boolean) as Array<{ label: string; href: string }>;

  return (
    <>
      <section className="hero">
        <div className="hero-bg" aria-hidden>
          <HeroBeams />
          <Gear className="hero-gear" />
          <span className="hero-outline">MONIXING</span>
        </div>
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="hero-kicker">
              <Candles className="kicker-candles" />
              Consultoria financeira · Fix your pocket!
            </span>
            <h1>
              Investir com <em>método</em>,<br />não com palpite.
            </h1>
            <p className="lead">
              A Monixing ajuda você a montar sua carteira, entender os indicadores e comparar alternativas em renda
              fixa, ações, FIIs e criptos. Sempre com o valor bruto, o líquido e o real lado a lado.
            </p>
            <div className="btn-row">
              <Link href="/carteira" className="btn btn-primary">Montar minha carteira</Link>
              <Link href="/agente" className="btn btn-ghost">Conversar com o FinAgent AI</Link>
            </div>
            <ul className="hero-proof">
              <li><strong>Fontes públicas</strong> Banco Central, Tesouro e B3</li>
              <li><strong>Sem promessa</strong> de rentabilidade</li>
              <li><strong>FinAgent AI</strong> educação financeira 24h</li>
            </ul>
          </div>
          <PocketCard />
        </div>
        <Flare />
      </section>

      <section className="section-tight">
        <div className="container">
          <div className="section-row">
            <div>
              <span className="eyebrow">Painel Monixing</span>
              <h2>O mercado de hoje em um só lugar</h2>
            </div>
            <span className="dim">Atualiza sozinho a cada minuto</span>
          </div>
          <MarketDashboard />
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <div className="section-row">
            <div>
              <span className="eyebrow">Mapa do mercado</span>
              <h2>Quem puxa a bolsa hoje</h2>
            </div>
            <Link href="/investimentos#renda-variavel">Explorar ações, FIIs e ETFs →</Link>
          </div>
          <MarketMap />
        </div>
      </section>

      {headlines.length > 0 && (
        <section className="section-tight">
          <div className="container">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, flexWrap: "wrap" }}>
              <div>
                <span className="eyebrow">Principais notícias</span>
                <h2>O que está mexendo com o mercado</h2>
              </div>
              <Link href="/noticias">Ver todas as notícias →</Link>
            </div>
            <div className="grid grid-3">
              {headlines.map((n) => <NewsCard key={n.id} n={n} />)}
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="container">
          <span className="eyebrow" data-n="01">O que fazemos</span>
          <h2>Tudo o que você precisa para organizar seus investimentos</h2>
          <div className="grid grid-4" style={{ marginTop: 28 }}>
            {SERVICES.map((s) => (
              <Link key={s.href} href={s.href} className="card-link">
                <div className="card" style={{ height: "100%" }}>
                  <div className="card-icon" aria-hidden>{s.icon}</div>
                  <h3>{s.title}</h3>
                  <p className="muted">{s.text}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <span className="eyebrow" data-n="02">Como funciona</span>
          <h2>Do zero à carteira em quatro passos</h2>
          <div className="grid grid-4 steps" style={{ marginTop: 28 }}>
            <div className="card"><h3>Diagnóstico</h3><p className="muted">Organize orçamento, dívidas e reserva de emergência antes de investir.</p></div>
            <div className="card"><h3>Perfil e objetivos</h3><p className="muted">Prazo, objetivo e tolerância a oscilações definem quanto risco faz sentido.</p></div>
            <div className="card"><h3>Alocação</h3><p className="muted">Distribua entre classes de ativos e diversifique dentro de cada uma.</p></div>
            <div className="card"><h3>Acompanhamento</h3><p className="muted">Rebalanceie periodicamente e acompanhe com a newsletter e o FinAgent.</p></div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="grid grid-2" style={{ alignItems: "center" }}>
            <div>
              <span className="eyebrow" data-n="03">Agente de IA</span>
              <h2>Conheça o FinAgent AI</h2>
              <p className="muted">
                Nosso agente consulta dados oficiais do Banco Central e cotações de mercado, faz contas de juros compostos
                e compara investimentos mostrando sempre o valor bruto, o líquido e o real, com as premissas de cada cálculo.
              </p>
              <ul className="muted" style={{ paddingLeft: "1.2em" }}>
                <li>Nunca inventa cotações ou indicadores: se o dado não estiver disponível, ele avisa.</li>
                <li>Diferencia rentabilidade nominal e real, bruta e líquida.</li>
                <li>Educacional: não promete rentabilidade nem dá recomendação de compra.</li>
              </ul>
              <Link href="/agente" className="btn btn-primary" style={{ marginTop: 8 }}>Fazer uma pergunta</Link>
            </div>
            <div className="card">
              <p className="dim" style={{ marginBottom: 8 }}>Exemplo de pergunta</p>
              <div className="msg msg-user" style={{ marginLeft: "auto", marginBottom: 12, maxWidth: "100%" }}>
                Vale mais um CDB de 110% do CDI ou uma LCI de 90% do CDI para 1 ano?
              </div>
              <div className="msg msg-assistant" style={{ maxWidth: "100%" }}>
                <span className="tool-chip">⚙ Comparando aplicações de renda fixa</span>
                <p className="muted" style={{ margin: 0 }}>
                  O FinAgent busca o CDI oficial do dia, aplica a tabela regressiva de IR ao CDB e compara os valores
                  líquidos, explicando quando a isenção da LCI compensa a taxa menor.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="newsletter">
        <div className="container">
          <div className="cta">
            <span className="eyebrow">Newsletter diária</span>
            <h2>Receba a Monixing Daily</h2>
            <p className="lead" style={{ marginBottom: 24 }}>
              Juros, bolsa, FIIs, cripto e um conceito do dia, em poucos minutos de leitura.{" "}
              <Link href="/newsletter">Ler a edição de hoje →</Link>
            </p>
            <NewsletterForm />
          </div>
        </div>
      </section>

      <section className="section" id="contato">
        <div className="container center">
          <img className="hero-logo" src="/logo-full.jpg" alt="Monixing - Fix your pocket!" width={1452} height={720} loading="lazy" />
          <span className="eyebrow">Consultoria</span>
          <h2>Quer um plano feito para você?</h2>
          <p className="lead" style={{ marginBottom: 24 }}>
            O site e o FinAgent ajudam a aprender. Para uma análise da sua situação, fale com um consultor da Monixing.
          </p>
          <div className="btn-row" style={{ justifyContent: "center" }}>
            {contact.length > 0 ? (
              contact.map((c) => (
                <a key={c.label} href={c.href} className="btn btn-primary" target="_blank" rel="noopener noreferrer">{c.label}</a>
              ))
            ) : (
              <Link href="/agente" className="btn btn-primary">Comece pelo FinAgent AI</Link>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
