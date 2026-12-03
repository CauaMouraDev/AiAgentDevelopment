import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { LEGAL, legalValue } from "@/content/site";

export const metadata: Metadata = {
  title: "Política de Privacidade e Cookies",
  description: "Como a Monixing trata dados pessoais, em conformidade com a LGPD (Lei 13.709/2018).",
};

export default function PrivacidadePage() {
  return (
    <LegalPage eyebrow="LGPD" title="Política de Privacidade e Cookies">
      <p>
        Esta política explica quais dados pessoais o site da Monixing trata, por que, com quem compartilha, por quanto
        tempo guarda e como você exerce seus direitos, nos termos da Lei Geral de Proteção de Dados (Lei 13.709/2018, “LGPD”).
      </p>

      <h2>1. Quem é o controlador</h2>
      <ul>
        <li>Razão social: {legalValue(LEGAL.razaoSocial)}</li>
        <li>CNPJ: {legalValue(LEGAL.cnpj)}</li>
        <li>Endereço: {legalValue(LEGAL.endereco)}</li>
        <li>
          Encarregado pelo tratamento de dados (DPO): {legalValue(LEGAL.encarregadoNome)} ·{" "}
          {LEGAL.encarregadoEmail ? <a href={`mailto:${LEGAL.encarregadoEmail}`}>{LEGAL.encarregadoEmail}</a> : "(a informar)"}
        </li>
      </ul>

      <h2>2. Quais dados tratamos e por quê</h2>
      <p>Coletamos o mínimo necessário. O site não exige cadastro, não pede CPF e não tem área logada.</p>
      <table>
        <thead>
          <tr><th>Situação</th><th>Dados</th><th>Finalidade</th><th>Base legal (LGPD, art. 7º)</th><th>Retenção</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>Inscrição na newsletter</td>
            <td>E-mail, data e hora do consentimento e versão desta política</td>
            <td>Enviar a Monixing Daily</td>
            <td>Consentimento (inciso I)</td>
            <td>Até você cancelar a inscrição</td>
          </tr>
          <tr>
            <td>Conversa com o FinAgent AI</td>
            <td>O texto que você digita</td>
            <td>Gerar a resposta da IA</td>
            <td>Execução do serviço que você solicitou (inciso V) e legítimo interesse (inciso IX)</td>
            <td>O site não guarda as conversas; elas ficam só no seu navegador até você fechar a página</td>
          </tr>
          <tr>
            <td>Qualquer acesso</td>
            <td>Endereço IP e dados técnicos da requisição</td>
            <td>Segurança, prevenção de abuso (limite de requisições) e funcionamento do site</td>
            <td>Legítimo interesse (inciso IX)</td>
            <td>Limite de requisições: em memória, até 1 hora. Registros técnicos da hospedagem: conforme a Vercel, por prazo curto</td>
          </tr>
        </tbody>
      </table>
      <p>
        <strong>Não envie dados sensíveis ao FinAgent AI</strong> (CPF, senhas, dados bancários, informações de saúde).
        Ele não precisa disso para responder.
      </p>

      <h2>3. Com quem compartilhamos</h2>
      <ul>
        <li><strong>Anthropic, PBC</strong> (EUA): processa as mensagens do FinAgent AI e gera a newsletter. Pelos termos comerciais da Anthropic, dados enviados pela API não são usados para treinar os modelos dela.</li>
        <li><strong>Vercel Inc.</strong> (EUA): hospedagem do site.</li>
        <li>
          <strong>Fontes de dados públicos</strong> (Banco Central, Tesouro Transparente, brapi.dev, CoinGecko, InfoMoney,
          Bloomberg Línea, Google News): são consultadas pelo nosso servidor. Seu navegador não se conecta a elas e nenhum
          dado pessoal seu é enviado.
        </li>
      </ul>
      <p>
        Como Anthropic e Vercel ficam nos Estados Unidos, há transferência internacional de dados, feita com base no art. 33
        da LGPD e nas garantias contratuais desses fornecedores. Não vendemos nem alugamos dados pessoais.
      </p>

      <h2 id="cookies">4. Cookies e tecnologias semelhantes</h2>
      <p>
        <strong>O site não usa cookies de publicidade, de análise de audiência nem scripts de rastreamento</strong>
        (como Google Analytics, Meta Pixel ou similares). As fontes tipográficas são hospedadas no próprio site.
      </p>
      <p>Usamos apenas o armazenamento local do navegador (localStorage), estritamente necessário, para lembrar:</p>
      <ul>
        <li>que você já viu o aviso de cookies (<code>mx-cookie-ok</code>);</li>
        <li>se você pausou as animações e a atualização automática (<code>mx-motion</code>).</li>
      </ul>
      <p>Você pode apagar esses dados a qualquer momento nas configurações do seu navegador.</p>

      <h2>5. Seus direitos (LGPD, art. 18)</h2>
      <p>
        Você pode pedir: confirmação de que tratamos seus dados, acesso, correção, anonimização, bloqueio ou eliminação,
        portabilidade, informação sobre compartilhamento, e revogar o consentimento a qualquer momento. Para cancelar a
        newsletter, use a página <Link href="/newsletter/cancelar">Cancelar inscrição</Link> ou o link em cada e-mail.
      </p>
      <p>
        Para os demais pedidos, escreva ao Encarregado:{" "}
        {LEGAL.encarregadoEmail ? <a href={`mailto:${LEGAL.encarregadoEmail}`}>{LEGAL.encarregadoEmail}</a> : "(e-mail a informar)"}.
        Respondemos em até 15 dias. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD), em gov.br/anpd.
      </p>

      <h2>6. Segurança</h2>
      <p>
        O site usa conexão criptografada (HTTPS), não guarda senhas e mantém as chaves de acesso a serviços apenas no servidor.
        Em caso de incidente de segurança que possa gerar risco relevante, comunicaremos os titulares e a ANPD.
      </p>

      <h2>7. Crianças e adolescentes</h2>
      <p>O site é destinado a maiores de 18 anos. Não coletamos intencionalmente dados de menores.</p>

      <h2>8. Alterações</h2>
      <p>Podemos atualizar esta política. A data no topo indica a versão em vigor; mudanças relevantes serão avisadas no site.</p>
    </LegalPage>
  );
}
