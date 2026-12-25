import type { Metadata } from "next";
import Link from "next/link";
import { IndicatorFolders } from "@/components/IndicatorFolders";
import { INDICATOR_GROUPS } from "@/content/indicadores";
import { PageCinema } from "@/components/fx/PageCinema";
import { FearGreed } from "@/components/sentiment/FearGreed";
import { CourseLibrary } from "@/components/learn/CourseLibrary";
import { COURSES } from "@/content/cursos";
import { getLiveSnapshot } from "@/lib/live-snapshot";
import { MacroPanel } from "@/components/MacroPanel";
import { getMacroPanel } from "@/lib/macro";
import { FuturesPanel } from "@/components/FuturesPanel";
import { getDi1Curve, getIfix } from "@/lib/b3";

export const revalidate = 30;

export const metadata: Metadata = {
  title: "Estudos: cursos e indicadores financeiros",
  description:
    "Cursos do zero ao avançado (finanças pessoais, montar carteira, gestão de risco, economia, análise de ações, renda fixa, psicologia do investidor e fintech) e trilha de indicadores com testes e dados ao vivo.",
};

export default async function IndicadoresPage() {
  const [live, macro, ifix, curve] = await Promise.all([getLiveSnapshot(), getMacroPanel(), getIfix().catch(() => null), getDi1Curve().catch(() => null)]);
  const lessons = COURSES.reduce((s, c) => s + c.lessons.length, 0);
  const concepts = INDICATOR_GROUPS.reduce((s, g) => s + g.items.length, 0);
  return (
    <>
      <section className="page-head fx-head scene-head">
        <PageCinema name="escada-saber" />
        <div className="container">
          <span className="eyebrow">Estudos</span>
          <h1>Aprenda finanças do zero ao avançado</h1>
          <p className="lead">
            {COURSES.length} cursos com {lessons} aulas e uma trilha de {concepts} indicadores, com testes rápidos, progresso salvo no seu
            navegador e valores de mercado atualizados ao vivo. O conteúdo se baseia em livros de referência, artigos acadêmicos e
            materiais do Banco Central, da CVM, da B3, da ANBIMA e do Tesouro Nacional.
          </p>
          <nav className="study-jump" aria-label="Seções de estudo">
            <a href="#cursos">Cursos</a><a href="#trilha">Trilha de indicadores</a><a href="#macro">Painel macro</a><a href="#juros-futuros">Juros futuros e IFIX</a><a href="#termometro">Termômetro do mercado</a>
          </nav>
        </div>
      </section>
      <section className="section-tight" id="cursos">
        <div className="container">
          <span className="eyebrow">Cursos</span>
          <h2>Cursos por tema</h2>
          <p className="lead-sm dim">Cada curso tem aulas curtas, pontos-chave, testes e a lista de referências usadas. Comece pelo nível básico se estiver no início.</p>
          <CourseLibrary courses={COURSES} />
        </div>
      </section>
      <section className="section-tight" id="trilha">
        <div className="container">
          <span className="eyebrow">Trilha de indicadores</span>
          <h2>Indicadores em pastas, por nível</h2>
          <p className="lead-sm dim">
            O que cada indicador mede, como calcular e como interpretar. Nenhum indicador sozinho diz se um investimento é bom.
            Filtre pelo nível, abra uma pasta e marque o que já aprendeu.
          </p>
          <IndicatorFolders groups={INDICATOR_GROUPS} live={live} />
        </div>
      </section>
      <section className="section-tight" id="macro">
        <div className="container">
          <span className="eyebrow">Economia em números</span>
          <h2>Painel macroeconômico</h2>
          <p className="lead-sm dim">Inflação por vários índices, juro da poupança, atividade e emprego, com a data de cada dado e as projeções do mercado no Boletim Focus.</p>
          <MacroPanel data={macro} />
        </div>
      </section>
      <section className="section-tight" id="juros-futuros">
        <div className="container">
          <span className="eyebrow">B3 em números</span>
          <h2>Juros futuros e IFIX</h2>
          <p className="lead-sm dim">A curva de DI futuro mostra quanto o mercado cobra de juro para cada prazo; o IFIX acompanha os fundos imobiliários mais negociados. Dados publicados pela B3, com o atraso de 15 minutos dos dados gratuitos.</p>
          <FuturesPanel ifix={ifix} curve={curve} />
        </div>
      </section>
      <section className="section-tight" id="termometro">
        <div className="container">
          <span className="eyebrow">Sentimento do mercado</span>
          <h2>Índices de medo e ganância</h2>
          <p className="lead-sm dim">
            De 0 (medo extremo) a 100 (ganância extrema). Medo costuma aparecer em quedas e alta volatilidade; ganância, em altas
            prolongadas. São termômetros de humor, não sinal de compra ou venda.
          </p>
          <FearGreed />
          <details className="card fg-method">
            <summary>Como o Termômetro B3 é calculado</summary>
            <p>Não existe um índice oficial de medo e ganância para a bolsa brasileira. Calculamos o nosso com dados públicos e a mesma lógica do índice da CNN: cada componente vira uma nota de 0 a 100 e o termômetro é a média simples dos componentes que tiverem dado no momento.</p>
            <ol>
              <li><strong>Momento:</strong> distância do Ibovespa para a média de 125 pregões. +8% ou mais = 100; −8% ou menos = 0.</li>
              <li><strong>Força do preço:</strong> posição do Ibovespa entre a mínima (0) e a máxima (100) de 52 semanas.</li>
              <li><strong>Volatilidade:</strong> volatilidade anualizada de 20 pregões dividida pela do ano. Igual à média = 50; 50% acima = 0; 50% abaixo = 100.</li>
              <li><strong>Bolsa × renda fixa:</strong> retorno do Ibovespa em 20 pregões menos o CDI do período. +6 pontos = 100; −6 pontos = 0.</li>
              <li><strong>Amplitude:</strong> porcentagem das ações mais negociadas da B3 (mais de 500 mil papéis) que sobem no dia, na leitura mais recente (atualizada a cada poucas horas).</li>
              <li><strong>Dólar:</strong> variação do dólar PTAX nos últimos pregões publicados. Real 5% mais fraco = 0; 5% mais forte = 100.</li>
            </ol>
            <p className="dim">Fontes: Ibovespa diário (B3, via Yahoo Finance), lista de ações da B3 (brapi), dólar PTAX e CDI (Banco Central). O índice dos EUA é o CNN Business Fear &amp; Greed, e o de cripto é o da Alternative.me, ambos exibidos como publicados.</p>
          </details>
        </div>
      </section>
      <section className="section-tight">
        <div className="container">
          <div className="cta">
            <h2>Ficou com dúvida?</h2>
            <p className="lead" style={{ marginBottom: 20 }}>Pergunte ao FinAgent AI: ele explica qualquer indicador com exemplos e dados atuais.</p>
            <Link href="/agente" className="btn btn-primary">Perguntar ao FinAgent AI</Link>
          </div>
        </div>
      </section>
    </>
  );
}
