import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { LEGAL, isPF, legalValue, privacyEmail } from "@/content/site";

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
      {isPF ? (
        <>
          <p>
            O site da Monixing é mantido por uma pessoa física, que decide sobre o tratamento dos dados pessoais descritos
            nesta política (controlador, LGPD, art. 5º, VI).
          </p>
          <ul>
            <li>Responsável: {legalValue(LEGAL.razaoSocial)}</li>
            {LEGAL.endereco ? <li>Endereço para correspondência: {LEGAL.endereco}</li> : null}
            <li>
              E-mail: {LEGAL.emailContato ? <a href={`mailto:${LEGAL.emailContato}`}>{LEGAL.emailContato}</a> : "(a informar)"}
            </li>
            {LEGAL.encarregadoNome || LEGAL.encarregadoEmail ? (
              <li>
                Encarregado pelo tratamento de dados (DPO): {legalValue(LEGAL.encarregadoNome)} ·{" "}
                {LEGAL.encarregadoEmail ? <a href={`mailto:${LEGAL.encarregadoEmail}`}>{LEGAL.encarregadoEmail}</a> : "(a informar)"}
              </li>
            ) : (
              <li>
                Canal de comunicação com o titular: o e-mail acima. Como agente de tratamento de pequeno porte, o responsável
                não indicou um encarregado (Resolução CD/ANPD nº 2/2022, art. 11) e responde pessoalmente aos pedidos.
              </li>
            )}
          </ul>
        </>
      ) : (
        <ul>
          <li>Razão social: {legalValue(LEGAL.razaoSocial)}</li>
          <li>CNPJ: {legalValue(LEGAL.cnpj)}</li>
          <li>Endereço: {legalValue(LEGAL.endereco)}</li>
          <li>
            Encarregado pelo tratamento de dados (DPO): {legalValue(LEGAL.encarregadoNome)} ·{" "}
            {LEGAL.encarregadoEmail ? <a href={`mailto:${LEGAL.encarregadoEmail}`}>{LEGAL.encarregadoEmail}</a> : "(a informar)"}
          </li>
        </ul>
      )}

      <h2>2. Quais dados tratamos e por quê</h2>
      <p>Coletamos o mínimo necessário. Todo o conteúdo é aberto: criar uma conta é opcional, e o site não pede CPF.</p>
      <table>
        <thead>
          <tr><th>Situação</th><th>Dados</th><th>Finalidade</th><th>Base legal (LGPD, art. 7º)</th><th>Retenção</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>Conta (cadastro e login, opcional)</td>
            <td>
              Nome, e-mail, senha (guardada só como hash criptográfico, que nem nós conseguimos ler), data de criação e versão
              dos Termos aceita. Com Google ou Apple: nome, e-mail e foto de perfil enviados por eles; nunca recebemos sua
              senha desses serviços. Com Apple, você pode escolher ocultar seu e-mail
            </td>
            <td>Criar e manter sua conta, autenticar o acesso e recuperar a senha</td>
            <td>Execução de contrato (inciso V)</td>
            <td>Até você excluir a conta em “Minha conta”, o que apaga os dados de forma definitiva</td>
          </tr>
          <tr>
            <td>Perfil de investidor salvo na conta (opcional)</td>
            <td>
              Respostas do estudo em “Montar carteira”: faixa de idade, renda e gastos mensais, reserva, estabilidade da renda,
              dependentes, situação de dívidas, objetivo, prazo, valores a investir e meta, tolerância a risco e preferências
              (renda recorrente, isenção de IR, exterior, cripto), além do perfil e da alocação calculados. Não pedimos CPF,
              banco nem dados de contas
            </td>
            <td>Guardar o seu estudo para você reabrir, comparar e atualizar depois</td>
            <td>Consentimento (inciso I), dado ao clicar em “Salvar na minha conta”</td>
            <td>Até você apagar o perfil ou excluir a conta em “Minha conta”. Sem salvar, as respostas ficam só no seu navegador</td>
          </tr>
          <tr>
            <td>Perfil da conta (opcional)</td>
            <td>
              Foto de perfil (recortada, reduzida para 512 px e regravada sem dados de localização antes do envio), como prefere ser chamado(a),
              celular, cidade e UF, além das preferências: modo de gestão padrão, receber novidades ou dicas por e-mail e reduzir animações
            </td>
            <td>Personalizar a sua conta e lembrar as suas escolhas em qualquer aparelho</td>
            <td>Execução de contrato (inciso V); para e-mails de novidades e dicas, consentimento (inciso I), dado ao ligar a opção</td>
            <td>Até você apagar o campo, remover a foto ou excluir a conta. A foto fica em endereço público difícil de adivinhar, para poder ser exibida no site</td>
          </tr>
          <tr>
            <td>Modo de gestão (pessoal, família ou empresa)</td>
            <td>
              Os números que você digita: rendas, gastos e categorias, dívidas (saldo, juros e parcela), reserva, metas, nomes ou apelidos
              de membros da família e, no modo empresa, faturamento, custos, prazos e caixa. Não pedimos CPF, CNPJ, banco nem dados de contas
            </td>
            <td>Calcular o Índice Fix your pocket e o plano de conserto e guardar o seu painel</td>
            <td>Execução do serviço que você solicitou (inciso V)</td>
            <td>Sem login, ficam só no seu navegador (<code>mx-gestao-v1</code>). Com login, também na sua conta, até você apagar os espaços ou excluir a conta</td>
          </tr>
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
            <td>O site não guarda as conversas no servidor; elas ficam só no seu navegador (<code>mx-finagent-v1</code>) até você usar “Limpar conversa” no próprio chat</td>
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
        <li><strong>Supabase Inc.</strong> (EUA): banco de dados e autenticação; armazena os dados e a foto da conta, o perfil de investidor e os espaços de gestão salvos e a lista da newsletter.</li>
        <li><strong>Google e Apple</strong>: só se você escolher entrar com eles; confirmam sua identidade e nos enviam nome, e-mail e foto.</li>
        <li>
          <strong>Fontes de dados públicos</strong> (Banco Central, Tesouro Direto, Tesouro Transparente, Yahoo Finance, Fundamentus, B3, brapi.dev, CoinGecko, CNN Business, Alternative.me, InfoMoney,
          Bloomberg Línea, Google News): são consultadas pelo nosso servidor. Seu navegador não se conecta a elas e nenhum
          dado pessoal seu é enviado.
        </li>
      </ul>
      <p>
        Como Anthropic, Vercel e Supabase ficam nos Estados Unidos, há transferência internacional de dados, feita com base no art. 33
        da LGPD e nas garantias contratuais desses fornecedores. Não vendemos nem alugamos dados pessoais.
      </p>

      <h2 id="cookies">4. Cookies e tecnologias semelhantes</h2>
      <p>
        <strong>O site não usa cookies de publicidade, de análise de audiência nem scripts de rastreamento</strong>
        (como Google Analytics, Meta Pixel ou similares). As fontes tipográficas são hospedadas no próprio site.
      </p>
      <p>
        Se você entrar na sua conta, usamos cookies de sessão estritamente necessários (nomes que começam com{" "}
        <code>sb-</code>), que mantêm você conectado com segurança. Eles não existem para quem não faz login e são apagados ao sair.
      </p>
      <p>Também usamos o armazenamento local do navegador (localStorage), estritamente necessário, para lembrar:</p>
      <ul>
        <li>o aceite dos Termos durante o login com Google ou Apple, apagado logo em seguida (<code>mx-terms-pending</code>);</li>
        <li>que você já viu o aviso de cookies (<code>mx-cookie-ok</code>);</li>
        <li>se você pausou as animações e a atualização automática (<code>mx-motion</code>);</li>
        <li>o seu painel do modo de gestão, quando você usa sem login (<code>mx-gestao-v1</code>), e o modo escolhido nas calculadoras (<code>mx-tools-mode</code>);</li>
        <li>as suas conversas com o FinAgent AI, para continuarem ao recarregar a página (<code>mx-finagent-v1</code>);</li>
        <li>o e-mail que você inscreveu na newsletter neste aparelho, só para mostrar o botão de cancelar a inscrição quando você voltar (<code>mx-newsletter</code>); ele é apagado ao cancelar;</li>
        <li>o progresso dos estudos (aulas concluídas e indicadores marcados como aprendidos), só para mostrar o seu avanço nos cursos (<code>mx-learn-v1</code>);</li>
        <li>a carteira anexada, o perfil e as corretoras escolhidas em “Anexe sua carteira” (<code>mx-wallet-v1</code>, <code>mx-wallet-profile</code>, <code>mx-brokers-v1</code>). Só os códigos dos ativos (ex.: PETR4) são enviados ao servidor, para buscar cotações e indicadores. Arquivos Excel, PDF e CSV são lidos só no seu navegador. Se você importar por link do Google Sheets, nosso servidor baixa a planilha do Google e a repassa ao seu navegador na hora, sem salvá-la nem registrar o conteúdo.</li>
      </ul>
      <p>
        No armazenamento da sessão (sessionStorage), que some ao fechar a aba, guardamos só se a animação de abertura do logo
        (<code>mx-logo-intro</code>) e a apresentação do FinAgent (<code>mx-agent-intro</code>) já foram exibidas, para não repeti-las.
      </p>
      <p>Você pode apagar esses dados a qualquer momento nas configurações do seu navegador.</p>

      <h2>5. Seus direitos (LGPD, art. 18)</h2>
      <p>
        Você pode pedir: confirmação de que tratamos seus dados, acesso, correção, anonimização, bloqueio ou eliminação,
        portabilidade, informação sobre compartilhamento, e revogar o consentimento a qualquer momento. Para corrigir seus dados, baixar uma cópia deles em arquivo (acesso e portabilidade) ou excluir sua conta, use a página{" "}
        <Link href="/conta">Minha conta</Link>, em “Privacidade e dados”. Para cancelar a
        newsletter, use a página <Link href="/newsletter/cancelar">Cancelar inscrição</Link> ou o link em cada e-mail.
      </p>
      <p>
        Para os demais pedidos, escreva {LEGAL.encarregadoEmail ? "ao Encarregado" : "para"}:{" "}
        {privacyEmail ? <a href={`mailto:${privacyEmail}`}>{privacyEmail}</a> : "(e-mail a informar)"}.
        Respondemos em até 15 dias. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD), em gov.br/anpd.
      </p>

      <h2>6. Segurança</h2>
      <p>
        O site usa conexão criptografada (HTTPS), guarda senhas apenas como hash criptográfico (nunca em texto), restringe o banco de dados para que cada pessoa só acesse a própria conta e mantém as chaves de acesso a serviços apenas no servidor.
        Em caso de incidente de segurança que possa gerar risco relevante, comunicaremos os titulares e a ANPD.
      </p>

      <h2>7. Crianças e adolescentes</h2>
      <p>O site é destinado a maiores de 18 anos. Não coletamos intencionalmente dados de menores.</p>

      <h2>8. Alterações</h2>
      <p>Podemos atualizar esta política. A data no topo indica a versão em vigor; mudanças relevantes serão avisadas no site.</p>
    </LegalPage>
  );
}
