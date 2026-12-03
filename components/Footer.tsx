import Link from "next/link";

export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="brand" style={{ marginBottom: 10 }}>
              <img src="/logo-mark.png" alt="" width={34} height={34} />
              <span className="wordmark">MONIXING</span>
            </div>
            <p>Fix your pocket! Consultoria financeira para quem quer investir com método, entender o que compra e cuidar do próprio dinheiro.</p>
          </div>
          <div>
            <h4>Aprenda</h4>
            <ul>
              <li><Link href="/indicadores">Indicadores financeiros</Link></li>
              <li><Link href="/carteira">Simulador de carteira</Link></li>
              <li><Link href="/newsletter">Monixing Daily</Link></li>
            </ul>
          </div>
          <div>
            <h4>Monixing</h4>
            <ul>
              <li><Link href="/investimentos">Produtos de investimento</Link></li>
              <li><Link href="/oportunidades">Radar de oportunidades</Link></li>
              <li><Link href="/noticias">Notícias</Link></li>
              <li><Link href="/agente">FinAgent AI</Link></li>
              <li><Link href="/#contato">Fale com um consultor</Link></li>
            </ul>
          </div>
        </div>
        <p className="disclaimer">
          Conteúdo educacional e informativo. As informações deste site e as respostas do FinAgent AI não constituem
          recomendação de compra ou venda de ativos nem substituem uma avaliação financeira profissional. Rentabilidade
          passada não garante rentabilidade futura. Cotações e indicadores vêm de fontes públicas (Banco Central do Brasil,
          Tesouro Transparente, brapi.dev, CoinGecko) e as notícias pertencem aos seus veículos (InfoMoney, Bloomberg Línea e
          outros via Google News) e podem ter atraso. © {new Date().getFullYear()} Monixing.
        </p>
      </div>
    </footer>
  );
}
