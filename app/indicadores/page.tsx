import type { Metadata } from "next";
import Link from "next/link";
import { IndicatorFolders } from "@/components/IndicatorFolders";
import { INDICATOR_GROUPS } from "@/content/indicadores";
import { PageFx } from "@/components/fx/PageFx";
import { FearGreed } from "@/components/sentiment/FearGreed";

export const revalidate = 900;

export const metadata: Metadata = {
  title: "Indicadores financeiros",
  description: "Aprenda Selic, CDI, IPCA, P/L, P/VP, ROE, Dividend Yield, vacância de FIIs, Sharpe e outros indicadores.",
};

export default function IndicadoresPage() {
  return (
    <>
      <section className="page-head fx-head">
        <PageFx variant="rain" />
        <div className="container">
          <span className="eyebrow">Aprenda</span>
          <h1>Indicadores financeiros</h1>
          <p className="lead">
            O que cada indicador mede, como calcular e, principalmente, como interpretar. Nenhum indicador sozinho diz se
            um investimento é bom: eles são peças de uma análise maior. Escolha uma pasta por tema financeiro e depois o assunto.
          </p>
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
              <li><strong>Amplitude:</strong> porcentagem das ações mais negociadas da B3 (mais de 500 mil papéis) que subiram no último pregão.</li>
              <li><strong>Dólar:</strong> variação do dólar PTAX nos últimos pregões publicados. Real 5% mais fraco = 0; 5% mais forte = 100.</li>
            </ol>
            <p className="dim">Fontes: Ibovespa diário (B3, via Yahoo Finance), lista de ações da B3 (brapi), dólar PTAX e CDI (Banco Central). O índice dos EUA é o CNN Business Fear &amp; Greed, e o de cripto é o da Alternative.me, ambos exibidos como publicados.</p>
          </details>
        </div>
      </section>
      <section className="section-tight">
        <div className="container">
          <IndicatorFolders groups={INDICATOR_GROUPS} />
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
