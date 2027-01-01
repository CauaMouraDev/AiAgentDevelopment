import { Suspense } from "react";
import Link from "next/link";
import { FinAgentShowcase } from "@/components/brand/FinAgentShowcase";
import { MarketDashboard } from "@/components/MarketDashboard";
import { NewsCard } from "@/components/NewsBrowser";
import { getNews, pickHeadlines } from "@/lib/news";
import { NewsletterForm } from "@/components/NewsletterForm";
import { SITE } from "@/content/site";
import { PocketCard } from "@/components/brand/PocketCard";
import { Candles, Flare, Gear } from "@/components/brand/Decor";
import { IconCarteira, IconDaily, IconFerramenta, IconGestao, IconIndicadores, IconProdutos, Seta } from "@/components/brand/Icons";
import { HeroPlot } from "@/components/brand/HeroPlot";
import { MarketMap } from "@/components/MarketMap";
import { MarketPulse } from "@/components/pulse/MarketPulse";
import { LogoShowcase } from "@/components/brand/LogoShowcase";
import { Lab } from "@/components/lab/Lab";
import { Learn } from "@/components/learn/Learn";
import { FearGreed } from "@/components/sentiment/FearGreed";
import { RateSurfaceSection } from "@/components/home/RateSurfaceSection";
import { MarketCinema } from "@/components/home/MarketCinema";
import { Agenda2027 } from "@/components/home/Agenda2027";

export const revalidate = 30;

const SERVICES = [
  {
    Icon: IconGestao,
    title: "Conserte seu bolso",
    text: "Modo de gestão pessoal, da família ou da empresa: um índice de 0 a 100 e um plano de conserto com o ganho de cada passo.",
    href: "/gestao",
  },
  {
    Icon: IconCarteira,
    title: "Monte sua carteira",
    text: "Descubra seu perfil, defina objetivos e veja uma alocação de referência entre renda fixa, ações, FIIs, exterior e cripto.",
    href: "/carteira",
  },
  {
    Icon: IconProdutos,
    title: "Produtos de investimento",
    text: "Tesouro, CDB, LCI, LCA, debêntures, ações, FIIs, ETFs e criptos com filtros por indexador e prazo.",
    href: "/investimentos",
  },
  {
    Icon: IconIndicadores,
    title: "Aprenda os indicadores",
    text: "P/L, P/VP, Dividend Yield, ROE, vacância, CDI, IPCA... cada indicador explicado com fórmula e exemplo.",
    href: "/indicadores",
  },
  {
    Icon: IconFerramenta,
    title: "Mesa de ferramentas",
    text: "Renda fixa, renda passiva, preço justo, financiamento, gestão de risco, marcação a mercado e desempenho. Modo simples e avançado.",
    href: "/ferramentas",
  },
  {
    Icon: IconDaily,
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
          <div className="hero-grid-paper" />
          <HeroPlot />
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
              <span className="hl"><span>Arrume o bolso.</span></span>
              <span className="hl"><span>Depois, faça ele <em className="hero-decode">render</em>.</span></span>
            </h1>
            <p className="lead">
              Monte a carteira, entenda os indicadores e compare renda fixa, ações, FIIs e cripto. Cada número
              aparece bruto, líquido de IR e descontada a inflação.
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

      <Suspense fallback={null}><RateSurfaceSection /></Suspense>

      <Suspense fallback={null}><MarketCinema /></Suspense>

      <section className="section-tight ir5-sec" id="ir-lci-lca-2027" aria-labelledby="ir5-h">
        <div className="container">
          <div className="notice ir5-notice">
            <strong id="ir5-h">IR de 5% em LCI, LCA, CRI, CRA e LIG a partir de 2027.</strong>{" "}
            A Lei 15.588/2026 (antigo PL 6.155/2026), sancionada em 15/12/2026 e publicada no Diário Oficial em 16/12/2026, cobra 5% de IR na fonte, em qualquer prazo,
            sobre os títulos emitidos ou integralizados a partir de 1º/01/2027. Os emitidos e integralizados até 31/12/2026 continuam isentos até o vencimento.
            Debêntures incentivadas e poupança seguem isentas. Os simuladores e o FinAgent AI já mostram as duas situações.{" "}
            <Link href="/investimentos#simulador-oferta">Simular uma oferta</Link>
          </div>
        </div>
      </section>

      <section className="section-tight" id="agenda-2027" aria-labelledby="ag27-h">
        <div className="container">
          <div className="section-row">
            <div>
              <span className="eyebrow">2027</span>
              <h2 id="ag27-h">Expectativas e agenda econômica</h2>
            </div>
            <span className="dim mono">Boletim Focus · Copom · Tesouro</span>
          </div>
          <Suspense fallback={null}><Agenda2027 /></Suspense>
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <div className="section-row">
            <div>
              <span className="eyebrow">Painel</span>
              <h2>Juros, dólar, bolsa e cripto agora</h2>
            </div>
            <span className="dim mono">atualiza a cada 60 s</span>
          </div>
          <Suspense fallback={null}><MarketDashboard /></Suspense>
        </div>
      </section>

      <section className="section-tight" id="medo-e-ganancia">
        <div className="container">
          <div className="section-row">
            <div>
              <span className="eyebrow">Sentimento</span>
              <h2>Medo ou ganância?</h2>
            </div>
            <span className="dim mono">0 = medo extremo · 100 = ganância extrema</span>
          </div>
          <Suspense fallback={null}><FearGreed /></Suspense>
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <div className="section-row">
            <div>
              <span className="eyebrow">Ao vivo</span>
              <h2>O mercado girando enquanto você lê</h2>
            </div>
            <span className="dim mono">relógio das bolsas · juros · curva</span>
          </div>
          <Suspense fallback={null}><MarketPulse /></Suspense>
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <div className="section-row">
            <div>
              <span className="eyebrow">Laboratório</span>
              <h2>Teste, digite, simule</h2>
            </div>
            <span className="dim mono">terminal com dados reais · metas</span>
          </div>
          <Suspense fallback={null}><Lab /></Suspense>
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <div className="section-row">
            <div>
              <span className="eyebrow">Entenda na prática</span>
              <h2>Mexa nos números e veja o conceito acontecer</h2>
            </div>
            <span className="dim mono">corrida · inflação · Selic</span>
          </div>
          <Suspense fallback={null}><Learn /></Suspense>
        </div>
      </section>

      <section className="section-tight">
        <div className="container">
          <div className="section-row">
            <div>
              <span className="eyebrow">Mapa do mercado</span>
              <h2>Quem puxa a bolsa hoje</h2>
            </div>
            <Link href="/investimentos#renda-variavel">Explorar ações, FIIs e ETFs <Seta /></Link>
          </div>
          <Suspense fallback={null}><MarketMap /></Suspense>
        </div>
      </section>

      {headlines.length > 0 && (
        <section className="section-tight">
          <div className="container">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, flexWrap: "wrap" }}>
              <div>
                <span className="eyebrow">Notícias</span>
                <h2>O que está mexendo com o mercado</h2>
              </div>
              <Link href="/noticias">Ver todas as notícias <Seta /></Link>
            </div>
            <div className="grid grid-3">
              {headlines.map((n) => <NewsCard key={n.id} n={n} />)}
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="container">
          <span className="eyebrow" data-n="01">Ferramentas</span>
          <h2>Cinco frentes, todas gratuitas</h2>
          <div className="grid grid-svc" style={{ marginTop: 28 }}>
            {SERVICES.map((s) => (
              <Link key={s.href} href={s.href} className="card-link">
                <div className="card" style={{ height: "100%" }}>
                  <div className="card-icon"><s.Icon /></div>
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
          <span className="eyebrow" data-n="02">Método</span>
          <h2>Primeiro arrumar, depois investir</h2>
          <ol className="method">
            <li><span className="method-n">01</span><h3>Diagnóstico</h3><p className="muted">Orçamento, dívidas e reserva de emergência vêm antes de qualquer aplicação.</p></li>
            <li><span className="method-n">02</span><h3>Perfil e objetivos</h3><p className="muted">Prazo, objetivo e tolerância a oscilações definem quanto risco faz sentido.</p></li>
            <li><span className="method-n">03</span><h3>Alocação</h3><p className="muted">Distribuir entre classes de ativos e diversificar dentro de cada uma.</p></li>
            <li><span className="method-n">04</span><h3>Revisão</h3><p className="muted">Rebalancear de tempos em tempos, com a newsletter e o FinAgent de apoio.</p></li>
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="grid grid-2" style={{ alignItems: "center" }}>
            <div>
              <span className="eyebrow" data-n="03">FinAgent AI</span>
              <h2>Pergunte. Ele mostra a conta.</h2>
              <p className="muted">
                Nosso agente consulta dados oficiais do Banco Central e cotações de mercado, faz contas de juros compostos
                e compara investimentos mostrando sempre o valor bruto, o líquido e o real, com as premissas de cada cálculo.
              </p>
              <ul className="muted" style={{ paddingLeft: "1.2em" }}>
                <li>Contas de renda fixa saem do mesmo motor da calculadora; os números do texto passam por uma conferência automática e o que não bater é sinalizado.</li>
                <li>Se um dado oficial não estiver disponível, ele avisa em vez de estimar. Ainda assim, confira antes de decidir.</li>
                <li>Diferencia rentabilidade nominal e real, bruta e líquida.</li>
                <li>Educacional: não promete rentabilidade nem dá recomendação de compra.</li>
              </ul>
              <Link href="/agente" className="btn btn-primary" style={{ marginTop: 8 }}>Fazer uma pergunta</Link>
            </div>
            <div className="card">
              <Suspense fallback={null}><FinAgentShowcase /></Suspense>
              <p className="dim" style={{ marginBottom: 8 }}>Exemplo de pergunta</p>
              <div className="msg msg-user" style={{ marginLeft: "auto", marginBottom: 12, maxWidth: "100%" }}>
                Vale mais um CDB de 110% do CDI ou uma LCI de 90% do CDI para 1 ano?
              </div>
              <div className="msg msg-assistant" style={{ maxWidth: "100%" }}>
                <span className="tool-chip"><IconFerramenta /> Comparando aplicações de renda fixa</span>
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
            <span className="eyebrow">Newsletter</span>
            <h2>Receba a Monixing Daily</h2>
            <p className="lead" style={{ marginBottom: 24 }}>
              Juros, bolsa, FIIs, cripto e um conceito do dia, em poucos minutos de leitura.{" "}
              <Link href="/newsletter">Ler a edição de hoje <Seta /></Link>
            </p>
            <NewsletterForm headlines={headlines.slice(0, 3).map((h) => ({ title: h.title, publisher: h.publisher }))} />
          </div>
        </div>
      </section>

      <section className="section" id="contato">
        <div className="container center">
          <Suspense fallback={null}><LogoShowcase /></Suspense>
          <span className="eyebrow">Consultoria</span>
          <h2>Prefere falar com uma pessoa?</h2>
          <p className="lead" style={{ marginBottom: 24 }}>
            {contact.length > 0
              ? "O site e o FinAgent ajudam a aprender. Para uma análise da sua situação, fale com um consultor da Monixing."
              : "O site e o FinAgent ajudam a aprender. O atendimento com um consultor da Monixing abre em breve; enquanto isso, o FinAgent AI responde suas dúvidas."}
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
