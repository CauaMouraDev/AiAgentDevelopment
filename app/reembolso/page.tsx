import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { LEGAL, isPF, legalValue } from "@/content/site";

export const metadata: Metadata = {
  title: "Política de Cancelamento e Reembolso",
  description: "Direito de arrependimento, cancelamento e reembolso dos serviços contratados com a Monixing.",
};

export default function ReembolsoPage() {
  return (
    <LegalPage eyebrow="Consumidor" title="Política de Cancelamento e Reembolso">
      <p>
        O conteúdo do site, o FinAgent AI e a newsletter Monixing Daily são <strong>gratuitos</strong>: não há cobrança e,
        portanto, nada a reembolsar. Esta política vale para serviços pagos da Monixing (como consultorias ou planos
        personalizados) contratados pela internet ou fora de um estabelecimento físico.
      </p>

      <h2>1. Direito de arrependimento (7 dias)</h2>
      <p>
        Conforme o art. 49 do Código de Defesa do Consumidor, você pode desistir da contratação em até{" "}
        <strong>7 dias corridos</strong> a partir da assinatura do contrato ou do pagamento, o que ocorrer por último, sem
        precisar justificar. Nesse caso, devolvemos <strong>100% do valor pago</strong>, inclusive eventuais taxas.
      </p>

      <h2>2. Cancelamento após 7 dias</h2>
      <ul>
        <li>Serviços ainda não iniciados: reembolso integral.</li>
        <li>Serviços em andamento: reembolso proporcional às etapas ainda não realizadas, conforme o contrato.</li>
        <li>Serviços já concluídos: não há reembolso, salvo falha na prestação, garantida a análise de cada caso.</li>
      </ul>

      <h2>3. Como pedir</h2>
      <p>
        Envie o pedido para{" "}
        {LEGAL.emailContato ? <a href={`mailto:${LEGAL.emailContato}`}>{LEGAL.emailContato}</a> : "(e-mail a informar)"}{" "}
        com seu nome e a data da contratação. Confirmamos o recebimento imediatamente, como determina o Decreto 7.962/2013.
      </p>

      <h2>4. Prazo e forma de devolução</h2>
      <p>
        O valor é devolvido pelo mesmo meio de pagamento em até 10 dias úteis após a confirmação do pedido. Em compras no
        cartão de crédito, o estorno aparece na fatura conforme o prazo da administradora.
      </p>

      <h2>5. Fornecedor</h2>
      <p>
        {isPF
          ? `${legalValue(LEGAL.razaoSocial)} (pessoa física)${LEGAL.endereco ? ` · ${LEGAL.endereco}` : ""}`
          : `${legalValue(LEGAL.razaoSocial)} · CNPJ ${legalValue(LEGAL.cnpj)} · ${legalValue(LEGAL.endereco)}`}
      </p>
    </LegalPage>
  );
}
