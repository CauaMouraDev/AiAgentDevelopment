import Link from "next/link";
import { LEGAL, SITE, isPF, legalValue } from "@/content/site";

/** Só mostra "Fale com um consultor" quando há um canal de verdade (WhatsApp, e-mail ou Instagram) em content/site.ts. */
const HAS_CONTACT = Boolean(SITE.whatsapp || SITE.email || SITE.instagram);
import { MonixingLogo } from "./brand/MonixingLogo";

export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid footer-grid-4">
          <div>
            <div className="brand" style={{ marginBottom: 10 }}>
              <MonixingLogo size={40} hoverSpin clickToSpin spinDuration={1.6} />
              <span className="wordmark">MONIXING</span>
            </div>
            <p>Fix your pocket! Educação financeira para quem quer investir com método, entender o que compra e cuidar do próprio dinheiro.</p>
          </div>
          <nav aria-label="Aprenda">
            <h2 className="footer-h">Aprenda</h2>
            <ul>
              <li><Link href="/gestao">Gestão do bolso</Link></li>
              <li><Link href="/indicadores">Estudos: cursos e indicadores</Link></li>
              <li><Link href="/carteira">Simulador de carteira</Link></li>
              <li><Link href="/ferramentas">Ferramentas financeiras</Link></li>
              <li><Link href="/newsletter">Monixing Daily</Link></li>
              <li><Link href="/noticias">Notícias</Link></li>
            </ul>
          </nav>
          <nav aria-label="Monixing">
            <h2 className="footer-h">Monixing</h2>
            <ul>
              <li><Link href="/investimentos">Produtos de investimento</Link></li>
              <li><Link href="/oportunidades">Radar Monixing</Link></li>
              <li><Link href="/agente">FinAgent AI</Link></li>
              <li>{HAS_CONTACT ? <Link href="/#contato">Fale com um consultor</Link> : <Link href="/agente">Tire dúvidas com o FinAgent AI</Link>}</li>
            </ul>
          </nav>
          <nav aria-label="Legal">
            <h2 className="footer-h">Legal</h2>
            <ul>
              <li><Link href="/privacidade">Política de Privacidade</Link></li>
              <li><Link href="/privacidade#cookies">Cookies</Link></li>
              <li><Link href="/termos">Termos de Uso</Link></li>
              <li><Link href="/metodologia">Fontes e metodologia</Link></li>
              <li><Link href="/reembolso">Cancelamento e reembolso</Link></li>
              <li><Link href="/termos#licencas">Licenças e créditos</Link></li>
              <li><Link href="/newsletter/cancelar">Cancelar newsletter</Link></li>
            </ul>
          </nav>
        </div>
        <div className="disclaimer">
          <p>
            Conteúdo educacional e informativo. As informações do site, as respostas do FinAgent AI e a newsletter (gerados por
            inteligência artificial) não constituem recomendação de compra ou venda de ativos nem consultoria ou análise de
            valores mobiliários (Resoluções CVM 19/2021 e 20/2021), e não substituem uma avaliação profissional. Investimentos
            envolvem riscos; rentabilidade passada não garante rentabilidade futura. Cotações e indicadores vêm de fontes
            públicas e de terceiros (Banco Central do Brasil, Tesouro Direto, Yahoo Finance, brapi.dev, CoinGecko). Câmbio e cripto atualizam a cada minuto; ações e índices da B3 têm atraso de 15 minutos, como a bolsa exige para dados gratuitos.
            As notícias pertencem aos seus veículos (InfoMoney, Bloomberg Línea e outros via Google News).
          </p>
          <p className="legal-data">
            © {new Intl.DateTimeFormat("pt-BR", { year: "numeric", timeZone: "America/Sao_Paulo" }).format(new Date())}{" "}
            {isPF
              ? `Monixing · mantido por ${legalValue(LEGAL.razaoSocial)}${LEGAL.endereco ? ` · ${LEGAL.endereco}` : ""}`
              : `${LEGAL.razaoSocial || "Monixing"} · CNPJ ${legalValue(LEGAL.cnpj)} · ${legalValue(LEGAL.endereco)}`}
            {LEGAL.registroCvm ? ` · ${LEGAL.registroCvm}` : ""}
            {LEGAL.emailContato ? <> · <a href={`mailto:${LEGAL.emailContato}`}>{LEGAL.emailContato}</a></> : null}
          </p>
        </div>
      </div>
    </footer>
  );
}
