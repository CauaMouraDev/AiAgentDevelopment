import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { LEGAL, isPF, legalValue } from "@/content/site";

export const metadata: Metadata = {
  title: "Termos de Uso",
  description: "Condições de uso do site da Monixing, do FinAgent AI e da newsletter Monixing Daily.",
};

export default function TermosPage() {
  return (
    <LegalPage eyebrow="Termos" title="Termos de Uso">
      <p>
        Ao usar este site você concorda com estes termos.{" "}
        {isPF ? (
          <>
            O site é mantido pela pessoa física {legalValue(LEGAL.razaoSocial)}
            {LEGAL.endereco ? `, com endereço para correspondência em ${LEGAL.endereco}` : ""} (“Monixing”).
          </>
        ) : (
          <>
            O site é mantido por {legalValue(LEGAL.razaoSocial)}, CNPJ {legalValue(LEGAL.cnpj)}, com sede em{" "}
            {legalValue(LEGAL.endereco)} (“Monixing”).
          </>
        )}
      </p>

      <h2>1. Natureza do conteúdo: educacional e informativo</h2>
      <ul>
        <li>
          O conteúdo do site, as respostas do FinAgent AI e a newsletter têm finalidade <strong>exclusivamente educacional e
          informativa</strong>. Não constituem recomendação de compra, venda ou manutenção de ativos, nem consultoria ou análise
          de valores mobiliários nos termos das Resoluções CVM 19/2021 e 20/2021.
        </li>
        <li>
          {LEGAL.registroCvm
            ? `Serviços de consultoria de valores mobiliários são prestados apenas em contrato próprio, por profissional registrado na CVM (${LEGAL.registroCvm}).`
            : "Serviços personalizados, quando contratados, são regidos por contrato próprio, que informa a qualificação e os registros profissionais aplicáveis."}
        </li>
        <li>Rentabilidade passada não garante rentabilidade futura. Investimentos têm riscos, inclusive de perda do capital.</li>
        <li>Simulações usam as taxas do dia mantidas constantes e premissas descritas junto a cada cálculo. Não são promessa de resultado.</li>
        <li>A presença de um ativo no Radar Monixing, no mapa do mercado ou nas listas de maiores altas e quedas não é indicação de investimento.</li>
      </ul>

      <h2>2. Inteligência artificial</h2>
      <p>
        O FinAgent AI e a newsletter Monixing Daily são gerados por inteligência artificial (modelos da Anthropic). A IA pode
        errar ou se basear em dados desatualizados. Confira as informações nas fontes indicadas antes de tomar decisões e,
        se precisar de orientação para o seu caso, procure um profissional habilitado.
      </p>

      <h2>3. Dados de mercado e notícias</h2>
      <ul>
        <li>
          Cotações e indicadores vêm de fontes públicas e de terceiros (Banco Central do Brasil, Tesouro Direto, Tesouro Transparente, B3, Yahoo Finance, Fundamentus,
          brapi.dev, CoinGecko, CNN Business e Alternative.me) e podem ter atraso, falhas ou indisponibilidade. Quando um dado falta, o site avisa em vez de estimar.
        </li>
        <li>
          As notícias pertencem aos respectivos veículos. Exibimos apenas título, um trecho curto e o link para a matéria
          original, sempre com o nome da fonte.
        </li>
        <li>
          Ofertas de renda fixa de bancos e corretoras só aparecem quando cadastradas pela Monixing, com a data da consulta.
          Condições reais dependem do emissor e podem mudar a qualquer momento.
        </li>
      </ul>

      <h2>4. Uso permitido</h2>
      <p>
        Não é permitido usar o site para fins ilícitos, tentar burlar os limites de uso, automatizar consultas em massa ao
        FinAgent AI ou copiar o conteúdo do site para fins comerciais sem autorização.
      </p>

      <h2 id="licencas">5. Propriedade intelectual e licenças</h2>
      <ul>
        <li>A marca Monixing, o logotipo e os textos do site pertencem {isPF ? "ao responsável pelo site" : "à Monixing"}.</li>
        <li>Fontes tipográficas IBM Plex Sans, Space Grotesk e JetBrains Mono: SIL Open Font License 1.1, hospedadas no próprio site.</li>
        <li>
          Componente visual adaptado da comunidade 21st.dev: “Market Heatmap” (ssych ui),
          usado conforme as condições de uso do 21st.dev e dos autores.
        </li>
        <li>
          Bibliotecas de código aberto: Next.js e React (MIT), Anthropic SDK (MIT), Zod (MIT), react-markdown e remark-gfm (MIT),
          fast-xml-parser (MIT), Supabase JS (MIT).
        </li>
        <li>O site não usa fotos ou ilustrações de bancos de imagem.</li>
      </ul>

      <h2>6. Conta e newsletter</h2>
      <p>
        Criar uma conta é opcional e exige 18 anos ou mais. Você é responsável por manter sua senha em sigilo e pelos acessos
        feitos com ela. Pode corrigir seus dados ou excluir a conta a qualquer momento em <Link href="/conta">Minha conta</Link>.
        Podemos suspender contas usadas em desacordo com estes Termos.
      </p>
      <p>
        A inscrição depende do seu consentimento e pode ser cancelada a qualquer momento em{" "}
        <Link href="/newsletter/cancelar">Cancelar inscrição</Link>. Veja a <Link href="/privacidade">Política de Privacidade</Link>.
      </p>

      <h2>7. Responsabilidade</h2>
      <p>
        A Monixing se esforça para manter o site correto e disponível, mas não responde por decisões de investimento tomadas
        com base no conteúdo educacional do site, por indisponibilidade de fontes de terceiros ou por eventos fora do seu
        controle, sem prejuízo dos direitos garantidos pelo Código de Defesa do Consumidor.
      </p>

      <h2>8. Lei aplicável e foro</h2>
      <p>
        Aplica-se a lei brasileira. Fica eleito o foro de {legalValue(LEGAL.foro)}, ressalvado o direito do consumidor de
        propor ação no foro do seu domicílio.
      </p>

      <h2>9. Contato</h2>
      <p>
        {LEGAL.emailContato ? <a href={`mailto:${LEGAL.emailContato}`}>{LEGAL.emailContato}</a> : "E-mail de contato (a informar)"}.
      </p>
    </LegalPage>
  );
}
