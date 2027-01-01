import type { Metadata } from "next";
import Link from "next/link";
import REPORT from "@/content/test-report.json";

export const metadata: Metadata = {
  title: "Auditoria financeira",
  description:
    "O que conferimos nos cálculos, dados e conteúdos da Monixing, os erros encontrados, como foram corrigidos, os testes automáticos e o que ainda está pendente.",
};

/** Data da última revisão desta página (America/Sao_Paulo). */
const ATUALIZADO = "21/12/2026";
// Contagem da última execução registrada (scripts/test-report.mjs), não um número digitado
const RUN = REPORT as { executadoEm: string; commitBase: string | null; alteracoesLocaisNaoCommitadas: boolean; total: number; aprovados: number; falhas: number; nomesDasFalhas: string[]; escopo: string };
const RUN_AT = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(RUN.executadoEm));
const TESTES_TXT = `${RUN.aprovados} de ${RUN.total} testes automáticos aprovados na execução de ${RUN_AT}`;

type Status = "ok" | "fixed" | "partial" | "pending" | "locked";
const STATUS: Record<Status, string> = {
  ok: "✅ Validado",
  fixed: "✅ Corrigido e testado",
  partial: "⚠️ Parcialmente validado",
  pending: "❌ Pendente",
  locked: "🔒 Depende de acesso ou documento oficial",
};

type Item = { erro: string; causa: string; correcao: string; antesDepois: string; status: Status; nota?: string };

const CICLOS: Array<{ id: string; titulo: string; data: string; itens: Item[] }> = [
  {
    id: "ciclo-1",
    titulo: "Ciclo 1: motor financeiro e dados de mercado",
    data: "16/12/2026",
    itens: [
      { erro: "Equivalência CDB × LCI superestimada", causa: "Fórmula linear: taxa isenta ÷ (1 − IR)", correcao: "Igualamos os rendimentos líquidos após a capitalização diária do CDI, com IOF", antesDepois: "LCI de 90% do CDI, CDI 13,65%, 1 ano: 109,1% → 107,83% do CDI", status: "fixed" },
      { erro: "Simulador de oferta multiplicava CDI × percentual", causa: "Aproximação (CDI × %) ÷ 100", correcao: "O percentual incide sobre a taxa DI diária", antesDepois: "110% de 13,65%: 15,015% → 15,11% a.a.", status: "fixed" },
      { erro: "FinAgent AI explicava 15,11% como 13,65% × 1,10", causa: "O modelo explicava sem a conta executada", correcao: "A ferramenta do agente devolve a fórmula real usada no cálculo", antesDepois: "A explicação passa a reproduzir a capitalização diária", status: "partial", nota: "A resposta do modelo não pôde ser testada automaticamente no ambiente de testes." },
      { erro: "Comparador do FinAgent AI ignorava o IOF", causa: "Rendimento líquido calculado sem IOF", correcao: "Bruto → IOF → IR sobre (bruto − IOF)", antesDepois: "Resgates com menos de 30 dias passam a pagar IOF", status: "fixed" },
      { erro: "Tabelas de IR e IOF duplicadas", causa: "Duas cópias da mesma regra", correcao: "Fonte única usada por todas as telas e pelo agente", antesDepois: "—", status: "fixed" },
      { erro: "Relógio dizia que a B3 fecha às 17h em dezembro", causa: "Horário fixo o ano todo", correcao: "Pregão até 18h com os EUA no horário padrão e 17h no horário de verão americano; feriados por regra; Quarta de Cinzas às 13h", antesDepois: "16/12/2026 às 15h10: “fecha em 2h49”", status: "fixed" },
      { erro: "Mesma ação com variações diferentes na barra e no mapa", causa: "Fontes diferentes: uma com 15 min de atraso, outra com cache de 3 h", correcao: "Mapa e lista usam a mesma fonte da barra, com o horário do último negócio", antesDepois: "Mesmo ativo, mesma fonte e metodologia", status: "partial", nota: "A fonte não responde no ambiente de testes; conferido em produção." },
      { erro: "Raio-X aplicava o CDI de hoje a 24 meses passados", causa: "CDI atual usado como constante", correcao: "CDI realizado mês a mês (Banco Central, SGS 4391) no período informado", antesDepois: "12/2024 a 11/2026: 29,2% → 30,1% (CDI realizado)", status: "fixed" },
      { erro: "Sharpe e Sortino com CDI médio constante", causa: "Taxa livre de risco fixa", correcao: "Excesso de retorno mês a mês sobre o CDI de cada mês", antesDepois: "—", status: "fixed" },
      { erro: "Notícia política classificada como “Bolsa e empresas”", causa: "Palavras soltas como “ações” e “resultado”", correcao: "Só termos de mercado; manchete política sem ativo vai para Economia", antesDepois: "Testado com manchetes reais de exemplo", status: "fixed" },
      { erro: "Dados legais da empresa fixos como “a informar”", causa: "Sem configuração", correcao: "Dados preenchidos por configuração do proprietário, sem mexer no código", antesDepois: "—", status: "locked", nota: "Os dados em si dependem do proprietário." },
      { erro: "Não havia página de metodologia", causa: "—", correcao: "Página de fontes e metodologia e “Como calculamos?” em cada ferramenta", antesDepois: "—", status: "fixed" },
    ],
  },
  {
    id: "ciclo-2",
    titulo: "Ciclo 2: datas reais, Tesouro com cupons, Monte Carlo e perfil",
    data: "17/12/2026",
    itens: [
      { erro: "À vista × parcelado usava meses médios de 30 dias", causa: "Sem calendário", correcao: "Modo com datas reais: vencimento em dia não útil vai para o próximo dia útil, dias úteis com feriados nacionais calculados por regra, IOF e IR por resgate, entrada e cashback", antesDepois: "Novo modo; o resultado pode diferir um pouco do modo rápido", status: "fixed" },
      { erro: "Tesouro com juros semestrais simulado como se não pagasse cupom", causa: "Ferramenta só tratava títulos sem cupom", correcao: "Nova simulação de NTN-F, IPCA+ com juros semestrais, Renda+ e Educa+, com IR por fluxo e reinvestimento opcional", antesDepois: "Ex.: IPCA+ 2035 com juros semestrais: 17 pagamentos", status: "partial", nota: "A taxa de custódia e o IR sobre cada cupom seguem as regras publicadas, mas não foram conferidos contra um extrato real." },
      { erro: "Monte Carlo com uma única taxa para a carteira inteira", causa: "Sem classes nem correlação", correcao: "Três classes correlacionadas (decomposição de Cholesky), até 10.000 trajetórias, intervalo de confiança e teste de convergência", antesDepois: "Matriz de correlação inválida é recusada com aviso", status: "fixed" },
      { erro: "Perfil mostrava 25,1% de renda variável num teto de 25%", causa: "Arredondamento depois de aplicar o teto", correcao: "O excesso do arredondamento volta para a renda fixa", antesDepois: "Encontrado por um teste com 5.000 respostas aleatórias", status: "fixed" },
      { erro: "Painel macro sem inflação ampla, PIB, desemprego e projeções", causa: "—", correcao: "IPCA-15, INPC, IGP-M, TR, desemprego, PIB e Boletim Focus do Banco Central", antesDepois: "—", status: "partial", nota: "O PIB usa a série dessazonalizada para a variação no trimestre. As medianas do Focus vêm direto do Banco Central e não puderam ser comparadas com o boletim em PDF." },
    ],
  },
  {
    id: "ciclo-3",
    titulo: "Ciclo 3: cursos, indicadores e newsletter",
    data: "17 e 18/12/2026",
    itens: [
      { erro: "Aula de taxa equivalente ensinava só a conta rápida", causa: "Fórmula linear apresentada como resultado final", correcao: "A aula mostra a conta exata, e o quiz pede o equivalente exato", antesDepois: "LCI de 90% do CDI por 1 ano (CDI 10%): 109,1% → 108,1%; LCA de 85% por 2 anos: 100% → 98,7%", status: "fixed" },
      { erro: "Come-cotas descrito só para fundos abertos", causa: "Texto anterior à mudança da lei", correcao: "Desde 2024 a regra vale também para a maioria dos fundos fechados (Lei 14.754/2023)", antesDepois: "—", status: "fixed" },
      { erro: "Quizzes e exemplos numéricos", causa: "Revisão de 8 cursos, 42 aulas e 68 indicadores", correcao: "39 quizzes e todos os exemplos recalculados", antesDepois: "Nenhum outro erro encontrado", status: "ok" },
      { erro: "Cancelamento da newsletter aceitava qualquer e-mail digitado", causa: "Sem prova de que o pedido vinha do inscrito", correcao: "Cancelamento por link assinado, pelo aparelho da inscrição ou pela conta", antesDepois: "Testado em produção com um e-mail de teste", status: "fixed" },
    ],
  },
  {
    id: "ciclo-4",
    titulo: "Ciclo 4: FinAgent e calculadora com o mesmo motor (implementação local, ainda não publicada)",
    data: "21/12/2026",
    itens: [
      { erro: "FinAgent dava R$ 12.744,18 e a calculadora R$ 12.763,38 para a mesma pergunta", causa: "O modelo converteu 110% do CDI em 13,65% × 1,10 = 15,015% a.a. por conta própria", correcao: "Núcleo único de renda fixa; perguntas claras são calculadas no servidor antes da IA e a tabela do chat vem direto do cálculo", antesDepois: "R$ 10 mil, CDB 110% do CDI, 2 anos: 12.744,18 → 12.763,38 (bruto 13.251,03; IR 487,65)", status: "fixed" },
      { erro: "\u201c2 anos\u201d virava 720 dias", causa: "24 × 30 dias", correcao: "Prazo na unidade dita, com a convenção anunciada (504 dias úteis / 730 corridos) ou datas reais", antesDepois: "IR 17,5% → 15%", status: "fixed" },
      { erro: "Calculadora chamava o ganho de \u201cCDB líquido\u201d", causa: "Rótulo ambíguo; o chat chamava de líquido o saldo", correcao: "Ganho líquido e saldo líquido separados", antesDepois: "R$ 2.763,38 de ganho = R$ 12.763,38 de saldo", status: "fixed" },
      { erro: "Barra e mapa podiam mostrar variações diferentes para o mesmo papel", causa: "Consultas separadas com caches de 5 s e 15 s", correcao: "O mapa usa a observação da barra para os papéis em comum", antesDepois: "VALE3 −0,15% × −0,14% (caso relatado; não reconferido com dados brutos)", status: "partial" },
      { erro: "Widget de bolsas dizia \u201cnão considera feriados\u201d", causa: "Rótulo antigo; o cálculo já aplicava feriados", correcao: "Rótulo com as limitações reais e testes da semana do Natal e da Quarta de Cinzas", antesDepois: "—", status: "fixed" },
      { erro: "Gestão de risco dizia \u201cperde no máximo\u201d", causa: "O stop não garante o preço de execução", correcao: "Perda estimada no stop e cenário de abertura com salto", antesDepois: "—", status: "fixed" },
      { erro: "Renda passiva mostrava R$ ∞ com juro real zero ou negativo", causa: "Perpetuidade sem solução finita", correcao: "Mensagem explicando e sugerindo prazo definido", antesDepois: "—", status: "fixed" },
    ],
  },
];

const VALIDADOS: Array<[string, string]> = [
  ["Juros compostos", "R$ 17.623,42"],
  ["CDB de 110% do CDI, 504 dias úteis", "bruto R$ 13.251,03; líquido R$ 12.763,38"],
  ["Juro real (Fisher)", "8,52%"],
  ["Renda passiva", "R$ 950.264,26"],
  ["Graham / Bazin", "R$ 50,82 / R$ 40,00"],
  ["SAC / Price (1ª parcela)", "R$ 3.567,07 / R$ 2.842,24, saldo final zero"],
  ["À vista × parcelado", "valor presente R$ 954,66; à vista vence por R$ 4,66"],
  ["Marcação a mercado", "−R$ 512,71"],
  ["Fluxo de caixa descontado", "R$ 14,55; bloqueia crescimento ≥ desconto"],
  ["Gordon", "bloqueia retorno exigido ≤ crescimento"],
  ["Inflação implícita", "6,16%"],
];

const PENDENTES: Array<{ item: string; status: Status; detalhe: string }> = [
  { item: "Lei 15.588/2026 (IR de 5% em LCI, LCA, CRI, CRA e LIG emitidas ou integralizadas a partir de 2027)", status: "ok", detalhe: "Conferido em 01/01/2027 no texto publicado pelo Senado: art. 36 (IR de 5% na fonte para pessoa física sobre LCI, CRI, LCA, CRA e LIG) e art. 38 (seguem isentos os emitidos e integralizados até 31/12/2026, inclusive no mercado secundário). Lei de 15/12/2026, publicada no Diário Oficial em 16/12/2026." },
  { item: "Respostas do FinAgent AI", status: "ok", detalhe: "Desde 21/12/2026 cada valor em R$ e % da resposta é conferido automaticamente com os resultados das ferramentas e das fontes oficiais; o chat mostra a conferência e lista o que não tem origem. Bateria de 8 perguntas rodada em produção. Os textos explicativos seguem as regras do sistema, sem conferência automática." },
  { item: "Dados legais da empresa", status: "locked", detalhe: "Razão social, CNPJ e endereço dependem do preenchimento pelo proprietário." },
  { item: "IFIX e contratos de DI futuro", status: "ok", detalhe: "Exibidos desde 21/12/2026 em Estudos (Juros futuros e IFIX) e na faixa de cotações, com dados da B3 (atraso de 15 min) e a hora de cada leitura." },
];

export default function AuditoriaPage() {
  const total = CICLOS.reduce((s, c) => s + c.itens.length, 0);
  return (
    <>
      <section className="page-head">
        <div className="container">
          <span className="eyebrow">Transparência</span>
          <h1>Auditoria financeira</h1>
          <p className="lead">
            Conferimos as contas, os dados e os conteúdos do site contra cenários de referência e fontes oficiais. Aqui estão os
            erros que encontramos, como corrigimos, o que foi testado e o que ainda depende de verificação.
          </p>
          <p className="dim">
            Atualizado em {ATUALIZADO} (horário de Brasília) · {total} itens revisados em {CICLOS.length} ciclos · {TESTES_TXT}
          </p>
        </div>
      </section>

      <section className="section-tight">
        <div className="container prose legal card">
          <h2 id="legenda">Como ler esta página</h2>
          <ul>
            {(Object.keys(STATUS) as Status[]).map((k) => <li key={k}>{STATUS[k]}</li>)}
          </ul>
          <p>
            Nada é marcado como corrigido sem teste. Quando uma verificação não pôde ser feita, dizemos o motivo. As fórmulas e
            fontes de cada número estão em <Link href="/metodologia">Fontes e metodologia</Link>.
          </p>

          {CICLOS.map((c) => (
            <div key={c.id}>
              <h2 id={c.id}>{c.titulo} <span className="dim">({c.data})</span></h2>
              <div className="table-wrap" tabIndex={0} role="region" aria-label={c.titulo}>
                <table>
                  <thead><tr><th>Item</th><th>Causa</th><th>Correção</th><th>Antes → depois</th><th>Status</th></tr></thead>
                  <tbody>
                    {c.itens.map((i) => (
                      <tr key={i.erro}>
                        <td><strong>{i.erro}</strong></td>
                        <td>{i.causa}</td>
                        <td>{i.correcao}</td>
                        <td>{i.antesDepois}</td>
                        <td>{STATUS[i.status]}{i.nota ? <span className="dim" style={{ display: "block" }}>{i.nota}</span> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          <h2 id="validados">Validado sem alteração</h2>
          <p>Cálculos conferidos por teste independente que já estavam corretos (cenários de referência):</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Cálculos validados">
            <table>
              <thead><tr><th>Cálculo</th><th>Resultado de referência</th><th>Status</th></tr></thead>
              <tbody>
                {VALIDADOS.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td><td>{STATUS.ok}</td></tr>)}
              </tbody>
            </table>
          </div>

          <h2 id="testes">Testes automáticos</h2>
          <p>
            Última execução: {RUN_AT} (Brasília), base {RUN.commitBase ?? "?"}{RUN.alteracoesLocaisNaoCommitadas ? " com alterações locais" : ""}: {RUN.aprovados} de {RUN.total} aprovados
            {RUN.falhas ? `, ${RUN.falhas} falha(s): ${RUN.nomesDasFalhas.join("; ")}` : ""}. São testes automáticos (sem rede); não substituem
            reconciliação externa nem revisão humana. Cobrem as fronteiras do IR (180, 360 e 720 dias) e do IOF
            (1 a 30 dias), a ordem IOF → IR, prejuízo sem IR, taxas zero e negativas, inflação negativa, entradas inválidas,
            valores extremos, feriados nacionais por regra, cupons do Tesouro, convergência do Monte Carlo, 5.000 perfis de
            investidor aleatórios e o link de cancelamento da newsletter.
          </p>

          <h2 id="pendencias">Pendências conhecidas</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Pendências">
            <table>
              <thead><tr><th>Item</th><th>Status</th><th>Detalhe</th></tr></thead>
              <tbody>
                {PENDENTES.map((p) => <tr key={p.item}><td>{p.item}</td><td>{STATUS[p.status]}</td><td>{p.detalhe}</td></tr>)}
              </tbody>
            </table>
          </div>

          <p className="dim">
            Encontrou um número errado? Conte para a gente pelo canal de contato no rodapé. Conteúdo educativo: não é
            recomendação de investimento.
          </p>
        </div>
      </section>
    </>
  );
}
