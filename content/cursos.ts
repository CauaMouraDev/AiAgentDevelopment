import type { Level, Quiz } from "./indicadores";

/**
 * Cursos da área de estudos. O conteúdo é escrito pela Monixing com base em livros consagrados,
 * artigos acadêmicos e materiais de instituições oficiais (listados em `sources` de cada curso).
 * As ideias são parafraseadas e atribuídas; não há citações literais inventadas.
 * Exemplos numéricos são sempre hipotéticos.
 */

export type SourceKind = "livro" | "instituição" | "artigo";
export type Source = { kind: SourceKind; title: string; author: string; url?: string };

export type Lesson = {
  id: string;
  title: string;
  minutes: number;
  body: string[];
  points: string[];
  /** Referência principal da aula (texto curto, ex.: "Markowitz (1952)"). */
  ref?: string;
  quiz?: Quiz;
};

export type CourseIcon = "seed" | "target" | "radar" | "globe" | "candles" | "shield" | "brain" | "chip";

export type Course = {
  id: string;
  title: string;
  level: Level;
  color: string;
  icon: CourseIcon;
  summary: string;
  lessons: Lesson[];
  sources: Source[];
};

const CVM: Source = { kind: "instituição", title: "Portal do Investidor", author: "CVM – Comissão de Valores Mobiliários", url: "https://www.gov.br/investidor/pt-br" };
const BCB_CID: Source = { kind: "instituição", title: "Cidadania Financeira", author: "Banco Central do Brasil", url: "https://www.bcb.gov.br/cidadaniafinanceira" };
const ANBIMA: Source = { kind: "instituição", title: "Como Investir", author: "ANBIMA", url: "https://comoinvestir.anbima.com.br" };
const B3EDU: Source = { kind: "instituição", title: "B3 Educação", author: "B3 – Brasil, Bolsa, Balcão", url: "https://edu.b3.com.br" };

export const COURSES: Course[] = [
  {
    id: "financas-pessoais",
    title: "Finanças pessoais: do orçamento ao primeiro investimento",
    level: 1,
    color: "#2dd4bf",
    icon: "seed",
    summary: "Organize o orçamento, saia das dívidas caras, monte a reserva e defina objetivos antes de investir.",
    lessons: [
      {
        id: "fp-orcamento",
        title: "Orçamento: para onde vai o seu dinheiro",
        minutes: 6,
        ref: "Warren e Tyagi; Banco Central (Cidadania Financeira)",
        body: [
          "Todo plano financeiro começa por saber quanto entra e quanto sai. Anote por um mês todas as despesas, inclusive as pequenas, e separe em fixas (aluguel, escola, contas) e variáveis (lazer, delivery, compras).",
          "Uma referência prática, popularizada por Elizabeth Warren e Amelia Tyagi no livro All Your Worth, é a divisão 50/30/20: até 50% da renda líquida para necessidades, até 30% para desejos e pelo menos 20% para poupança e quitação de dívidas. Os percentuais são um ponto de partida, não uma regra rígida.",
          "O Banco Central recomenda, em seus cadernos de educação financeira, tratar a poupança como uma despesa fixa: separar o valor logo que o salário cai, em vez de guardar o que sobrar no fim do mês.",
        ],
        points: ["Registre tudo por pelo menos um mês.", "Separe necessidades, desejos e poupança.", "Pague-se primeiro: poupe no início do mês."],
        quiz: {
          q: "Na regra 50/30/20, qual parcela vai para poupança e quitação de dívidas?",
          options: ["50%", "30%", "20%"],
          answer: 2,
          why: "20% para poupança e dívidas; 50% para necessidades e 30% para desejos.",
        },
      },
      {
        id: "fp-dividas",
        title: "Dívidas: quais pagar primeiro",
        minutes: 6,
        ref: "Banco Central (Estatísticas de crédito e Cidadania Financeira)",
        body: [
          "Antes de investir, elimine dívidas com juros maiores do que qualquer investimento seguro pode render. O rotativo do cartão de crédito e o cheque especial estão entre as linhas mais caras do mercado, segundo as estatísticas de juros publicadas pelo Banco Central.",
          "Liste as dívidas com saldo, taxa mensal e parcela. Priorize as de maior taxa (método avalanche) ou, se precisar de motivação, as de menor saldo (método bola de neve). Trocar uma dívida cara por uma mais barata (portabilidade ou crédito consignado) também reduz o custo.",
          "Compare sempre o Custo Efetivo Total (CET), que inclui juros, tarifas, seguros e impostos. A instituição é obrigada a informar o CET antes da contratação.",
        ],
        points: ["Quite primeiro as dívidas de juros mais altos.", "Compare pelo CET, não só pela taxa de juros.", "Portabilidade de crédito é um direito do cliente."],
        quiz: {
          q: "O que deve ser comparado para saber qual empréstimo é mais barato?",
          options: ["Só o valor da parcela", "O Custo Efetivo Total (CET)", "O prazo"],
          answer: 1,
          why: "O CET reúne juros, tarifas, seguros e impostos. Uma parcela menor pode esconder um custo total maior.",
        },
      },
      {
        id: "fp-reserva",
        title: "Reserva de emergência",
        minutes: 5,
        ref: "CVM (Portal do Investidor); Tesouro Direto",
        body: [
          "A reserva protege seus investimentos de longo prazo: com ela, você não precisa vender ações ou títulos longos em um momento ruim para pagar um imprevisto.",
          "O tamanho depende da estabilidade da renda: uma referência comum é de 3 a 6 meses de custo de vida para assalariados e de 6 a 12 meses para autônomos. O dinheiro deve ficar em aplicações com baixo risco e resgate rápido, como Tesouro Selic ou CDB com liquidez diária de instituição sólida, dentro do limite do FGC.",
          "Monte a reserva aos poucos com aportes mensais e reponha o que usar. Só depois dela completa faz sentido aumentar a parte em ativos que oscilam.",
        ],
        points: ["3 a 12 meses de custo de vida, conforme a estabilidade da renda.", "Segurança e liquidez valem mais que rentabilidade aqui.", "Reponha a reserva sempre que usar."],
      },
      {
        id: "fp-objetivos",
        title: "Objetivos e prazos",
        minutes: 5,
        ref: "ANBIMA (Como Investir); CVM (suitability)",
        body: [
          "Cada objetivo tem um prazo e, por isso, um tipo de investimento adequado. Dinheiro para daqui a um ano não deve ficar em ações; dinheiro para a aposentadoria, daqui a 30 anos, pode suportar mais oscilação.",
          "Defina objetivos específicos, com valor e data: \"R$ 30 mil para a entrada do apartamento em 4 anos\" é mais útil que \"comprar um imóvel\". Com valor e prazo, dá para calcular o aporte mensal necessário no Simulador de metas.",
          "Em geral: curto prazo (até 2 anos) pede pós-fixados com liquidez; médio prazo (2 a 5 anos) admite prefixados e IPCA+ com vencimento próximo da data; longo prazo (acima de 5 anos) permite uma parte maior em renda variável.",
        ],
        points: ["Objetivo = valor + prazo.", "O prazo define quanto risco cabe.", "Case o vencimento do título com a data do objetivo."],
        quiz: {
          q: "Você vai precisar do dinheiro em 10 meses. Qual opção é mais adequada?",
          options: ["Ações", "Tesouro IPCA+ 2045", "CDB pós-fixado com liquidez"],
          answer: 2,
          why: "No curto prazo, o pós-fixado com liquidez evita perdas por oscilação ou marcação a mercado.",
        },
      },
      {
        id: "fp-primeiro",
        title: "O primeiro investimento, com segurança",
        minutes: 6,
        ref: "CVM (Portal do Investidor); Banco Central",
        body: [
          "Escolha uma corretora autorizada pelo Banco Central e pela CVM. Você pode consultar a autorização no site da CVM e no do Banco Central antes de abrir a conta.",
          "Confira custos (taxa de custódia, corretagem, taxa de administração de fundos) e leia o material do produto: indexador, prazo, liquidez, garantia (FGC ou não) e tributação.",
          "Desconfie de promessas de retorno alto e garantido, pressão para decidir rápido e pedidos de transferência para contas de pessoas físicas: são características típicas de golpes, segundo os alertas da CVM.",
        ],
        points: ["Use apenas instituições autorizadas.", "Leia indexador, prazo, liquidez, garantia e IR.", "Retorno alto garantido é sinal de golpe."],
      },
    ],
    sources: [
      BCB_CID,
      CVM,
      { kind: "instituição", title: "Tesouro Direto", author: "Tesouro Nacional", url: "https://www.tesourodireto.com.br" },
      { kind: "livro", title: "All Your Worth: The Ultimate Lifetime Money Plan", author: "Elizabeth Warren e Amelia Warren Tyagi" },
      { kind: "livro", title: "A Psicologia Financeira", author: "Morgan Housel" },
      { kind: "livro", title: "Como Organizar Sua Vida Financeira", author: "Gustavo Cerbasi" },
    ],
  },
  {
    id: "montar-carteira",
    title: "Como montar uma carteira de investimentos",
    level: 2,
    color: "#f472b6",
    icon: "target",
    summary: "Perfil, alocação entre classes, diversificação, custos e rebalanceamento, com base na teoria moderna de carteiras.",
    lessons: [
      {
        id: "mc-perfil",
        title: "Perfil, objetivos e horizonte",
        minutes: 6,
        ref: "CVM, Resolução 30/2021 (dever de verificar a adequação)",
        body: [
          "A regulação da CVM exige que corretoras e assessores verifiquem se um produto é adequado ao cliente (suitability), considerando objetivos, situação financeira e conhecimento. A mesma lógica vale para quem monta a própria carteira.",
          "Três perguntas guiam a carteira: para que é o dinheiro, quando você vai precisar dele e quanto de queda temporária você suporta sem vender. A resposta à terceira costuma ser menor do que as pessoas imaginam antes de viver uma crise.",
          "Registre essas respostas por escrito. Elas formam a sua política de investimentos e evitam decisões por impulso quando o mercado oscila.",
        ],
        points: ["Objetivo, prazo e tolerância a perdas definem a carteira.", "Escreva a sua política de investimentos.", "Refaça o perfil quando a vida mudar."],
      },
      {
        id: "mc-alocacao",
        title: "Alocação de ativos: a decisão mais importante",
        minutes: 7,
        ref: "Brinson, Hood e Beebower (1986); Bodie, Kane e Marcus",
        body: [
          "Alocação de ativos é decidir quanto vai para cada classe: renda fixa pós-fixada, inflação, prefixada, ações, FIIs, exterior e alternativos. Um estudo clássico de Brinson, Hood e Beebower (1986), com fundos de pensão americanos, concluiu que a política de alocação explicava a maior parte da variação dos retornos ao longo do tempo, mais do que a escolha de ativos individuais.",
          "Na prática, defina percentuais-alvo por classe de acordo com o perfil e faça cada aporte respeitando esses alvos. Escolher a melhor ação importa menos do que ter a proporção certa entre renda fixa e renda variável.",
          "Exemplo hipotético para um perfil moderado: 50% renda fixa (parte pós-fixada, parte IPCA+), 25% ações, 10% FIIs, 10% exterior e 5% alternativos. Não é recomendação: é só uma ilustração de como os alvos são escritos.",
        ],
        points: ["Defina percentuais-alvo por classe.", "A proporção entre classes pesa mais que a escolha de cada ativo.", "Use os aportes para seguir os alvos."],
        quiz: {
          q: "Segundo o estudo de Brinson, Hood e Beebower, o que explica a maior parte da variação dos retornos de uma carteira?",
          options: ["A escolha de cada ação", "A política de alocação entre classes", "O momento de compra"],
          answer: 1,
          why: "O estudo apontou a política de alocação de ativos como o principal fator da variação dos retornos.",
        },
      },
      {
        id: "mc-diversificacao",
        title: "Diversificação e correlação (Markowitz)",
        minutes: 7,
        ref: "Harry Markowitz, Portfolio Selection (1952)",
        body: [
          "Harry Markowitz mostrou, em 1952, que o risco de uma carteira não é a média dos riscos dos ativos: depende de como eles se movem juntos (correlação). Combinar ativos que não caem ao mesmo tempo reduz a oscilação total sem necessariamente reduzir o retorno esperado. O trabalho deu origem à teoria moderna de carteiras e a um Nobel de Economia em 1990.",
          "A fronteira eficiente é o conjunto de carteiras com o maior retorno esperado para cada nível de risco. Nenhum investidor precisa calcular a fronteira para aplicar a ideia: basta diversificar entre classes, setores, emissores e moedas diferentes.",
          "Diversificar não elimina o risco de mercado (sistemático), que atinge quase tudo em uma crise. Elimina boa parte do risco específico de cada empresa ou emissor.",
        ],
        points: ["Risco da carteira depende da correlação entre os ativos.", "Diversifique entre classes, setores, emissores e moedas.", "Diversificação reduz o risco específico, não o sistemático."],
        quiz: {
          q: "Qual tipo de risco a diversificação consegue reduzir bastante?",
          options: ["Risco sistemático (de mercado)", "Risco específico de cada empresa", "Nenhum"],
          answer: 1,
          why: "O risco específico se dilui com muitos ativos; o sistemático afeta o mercado inteiro.",
        },
      },
      {
        id: "mc-custos",
        title: "Custos, índices e ETFs",
        minutes: 6,
        ref: "John C. Bogle; Burton Malkiel",
        body: [
          "John Bogle, fundador da Vanguard, defendeu que custos são um dos poucos fatores que o investidor controla totalmente: cada ponto percentual de taxa sai do seu retorno todos os anos, e o efeito se acumula com os juros compostos.",
          "Burton Malkiel, em Um Passeio Aleatório por Wall Street, mostra que a maioria dos gestores ativos não supera o índice de referência no longo prazo depois dos custos. Por isso, fundos de índice e ETFs de baixo custo são uma base eficiente para muitas carteiras.",
          "Exemplo hipotético: R$ 100 mil por 20 anos a 10% ao ano viram cerca de R$ 672 mil; com 2% de taxa ao ano (8% líquido), cerca de R$ 466 mil. A diferença de R$ 206 mil é o custo acumulado.",
        ],
        points: ["Taxas se acumulam como juros compostos, contra você.", "ETFs e fundos de índice são bases de baixo custo.", "Compare sempre o retorno líquido de taxas."],
        quiz: {
          q: "Por que uma taxa de 2% ao ano pesa tanto em 20 anos?",
          options: ["Porque é cobrada só uma vez", "Porque reduz o capital que rende juros compostos todo ano", "Não pesa"],
          answer: 1,
          why: "A taxa reduz o saldo todos os anos, e o saldo menor rende menos nos anos seguintes.",
        },
      },
      {
        id: "mc-rebalanceamento",
        title: "Rebalanceamento e disciplina",
        minutes: 5,
        ref: "David Swensen, Pioneering Portfolio Management",
        body: [
          "Com o tempo, as classes que sobem ganham peso e a carteira se afasta dos alvos. David Swensen, que geriu o fundo patrimonial da Universidade Yale por mais de três décadas, defendia rebalancear com disciplina para manter o risco planejado.",
          "Há duas formas comuns: por calendário (a cada 6 ou 12 meses) ou por bandas (quando uma classe se afasta mais de alguns pontos do alvo). Usar os novos aportes para comprar o que está abaixo do alvo evita vender e pagar imposto.",
          "Rebalancear obriga a comprar o que caiu e vender o que subiu, o contrário do impulso natural. A ferramenta Raio-X da carteira, em Monte sua carteira, mostra o desvio de cada classe.",
        ],
        points: ["Rebalanceie por calendário ou por bandas.", "Prefira usar aportes a vender.", "A disciplina mantém o risco que você escolheu."],
      },
    ],
    sources: [
      { kind: "artigo", title: "Portfolio Selection (The Journal of Finance)", author: "Harry Markowitz, 1952" },
      { kind: "artigo", title: "Determinants of Portfolio Performance (Financial Analysts Journal)", author: "Gary Brinson, Randolph Hood e Gilbert Beebower, 1986" },
      { kind: "livro", title: "O Pequeno Livro do Investimento de Bom Senso", author: "John C. Bogle" },
      { kind: "livro", title: "Um Passeio Aleatório por Wall Street", author: "Burton G. Malkiel" },
      { kind: "livro", title: "Pioneering Portfolio Management", author: "David F. Swensen" },
      { kind: "livro", title: "Investimentos", author: "Zvi Bodie, Alex Kane e Alan J. Marcus" },
      CVM,
      ANBIMA,
    ],
  },
  {
    id: "gestao-risco",
    title: "Como gerir risco",
    level: 3,
    color: "#fb923c",
    icon: "radar",
    summary: "Tipos de risco, como medir, tamanho de posição, eventos extremos, proteção e ciclos de mercado.",
    lessons: [
      {
        id: "gr-tipos",
        title: "O que é risco e quais são os tipos",
        minutes: 6,
        ref: "Peter Bernstein, Desafio aos Deuses",
        body: [
          "Peter Bernstein conta, em Desafio aos Deuses, como a ideia de medir e administrar o risco transformou as finanças. Risco não é só a chance de perder: é a incerteza sobre o resultado.",
          "Os principais tipos para o investidor pessoa física são: risco de mercado (preços oscilam), de crédito (o emissor não paga), de liquidez (não conseguir vender sem desconto), de inflação (perder poder de compra), cambial, de concentração e operacional (golpes, erros, falhas de custódia).",
          "Cada ativo carrega uma combinação diferente: o Tesouro Selic tem pouco risco de mercado; uma debênture longa tem risco de crédito, de mercado e de liquidez ao mesmo tempo.",
        ],
        points: ["Risco é incerteza sobre o resultado.", "Identifique mercado, crédito, liquidez, inflação, câmbio e concentração.", "Um mesmo ativo pode somar vários riscos."],
        quiz: {
          q: "Não conseguir vender um título antes do vencimento sem dar desconto é qual risco?",
          options: ["Risco de crédito", "Risco de liquidez", "Risco cambial"],
          answer: 1,
          why: "Liquidez é a facilidade de vender sem perder valor.",
        },
      },
      {
        id: "gr-medir",
        title: "Medindo o risco: volatilidade, drawdown e VaR",
        minutes: 7,
        ref: "Bodie, Kane e Marcus; CFA Institute",
        body: [
          "A volatilidade (desvio-padrão dos retornos) é a medida mais usada, mas trata altas e quedas da mesma forma. O drawdown máximo mostra a pior queda do pico ao vale, que é o que o investidor realmente sente.",
          "O VaR estima a perda que não deve ser ultrapassada em um nível de confiança (por exemplo, 95% dos dias). O CVaR mede a perda média nos piores casos, além do VaR. Ambos dependem do histórico usado e podem subestimar crises.",
          "Use as medidas em conjunto e sempre pergunte: qual a pior queda que esta carteira já teve e eu aguentaria passar por ela de novo?",
        ],
        points: ["Volatilidade mede oscilação; drawdown, a dor da queda.", "VaR e CVaR resumem perdas prováveis e extremas.", "Medidas históricas não garantem o futuro."],
        quiz: {
          q: "Uma carteira caiu de R$ 200 mil para R$ 150 mil antes de se recuperar. Qual foi o drawdown?",
          options: ["25%", "33%", "50%"],
          answer: 0,
          why: "(200 − 150) ÷ 200 = 25%.",
        },
      },
      {
        id: "gr-posicao",
        title: "Tamanho de posição e limites",
        minutes: 6,
        ref: "Princípios de gestão de risco (CFA Institute)",
        body: [
          "A forma mais simples de controlar risco é limitar quanto cada ativo pode pesar. Exemplo hipotético de política: nenhuma ação acima de 10% da parte em ações e nenhum emissor privado acima do limite do FGC.",
          "Defina também limites por setor e por classe. Uma carteira com cinco ações de bancos tem, na prática, uma aposta só.",
          "Limites escritos antes da compra evitam que um ativo que subiu muito passe a dominar a carteira sem que você tenha decidido isso.",
        ],
        points: ["Limite o peso de cada ativo, setor e emissor.", "Concentração escondida é risco: olhe o setor.", "Escreva os limites antes de comprar."],
      },
      {
        id: "gr-caudas",
        title: "Eventos extremos e cisnes negros",
        minutes: 6,
        ref: "Nassim Nicholas Taleb, A Lógica do Cisne Negro",
        body: [
          "Nassim Taleb chama de cisne negro um evento raro, de grande impacto e que só parece previsível depois que acontece. Crises financeiras e pandemias são exemplos.",
          "A lição prática não é tentar prever esses eventos, mas montar uma carteira que sobreviva a eles: reserva de emergência, pouca alavancagem, diversificação real e nenhum ativo capaz de quebrar o seu plano sozinho.",
          "Modelos baseados na curva normal subestimam a frequência de quedas extremas nos mercados. Por isso, teste cenários: o que acontece se a bolsa cair 40% e o dólar subir 30%?",
        ],
        points: ["Prepare-se para sobreviver, não para prever.", "Evite alavancagem e concentração.", "Teste cenários extremos na carteira."],
        quiz: {
          q: "Qual é a melhor defesa contra cisnes negros, segundo a lógica de Taleb?",
          options: ["Prever o próximo evento", "Montar uma carteira robusta, sem alavancagem excessiva", "Concentrar no ativo mais seguro do momento"],
          answer: 1,
          why: "Esses eventos não são previsíveis; a defesa é a robustez da carteira.",
        },
      },
      {
        id: "gr-protecao",
        title: "Proteções: dólar, inflação e liquidez",
        minutes: 6,
        ref: "Tesouro Direto; B3 Educação",
        body: [
          "Algumas classes tendem a se comportar bem quando outras sofrem. No Brasil, exposição ao dólar (ETFs e BDRs de ativos no exterior) costuma ajudar em crises domésticas; títulos IPCA+ protegem contra a inflação no longo prazo.",
          "Liquidez também é proteção: ter caixa permite aproveitar quedas sem vender ativos com prejuízo.",
          "Derivativos (opções e futuros) podem proteger posições, mas exigem conhecimento e envolvem riscos próprios. A B3 oferece cursos gratuitos sobre o funcionamento desses instrumentos.",
        ],
        points: ["Exterior e IPCA+ são proteções comuns.", "Caixa é opção de compra nas crises.", "Derivativos exigem estudo antes de usar."],
      },
      {
        id: "gr-ciclos",
        title: "Ciclos de mercado e pensamento de segundo nível",
        minutes: 6,
        ref: "Howard Marks, O Mais Importante para o Investidor",
        body: [
          "Howard Marks, cofundador da Oaktree, descreve os mercados como pêndulos entre euforia e pânico. O risco é maior quando todos acham que ele é baixo, porque os preços já embutem otimismo demais.",
          "Ele chama de pensamento de segundo nível perguntar não só \"esta empresa é boa?\", mas \"o que o preço já reflete e o que o consenso pode estar ignorando?\".",
          "O Termômetro de medo e ganância nesta página é uma forma de observar o humor do mercado. Use como contexto, nunca como sinal isolado de compra ou venda.",
        ],
        points: ["Euforia aumenta o risco; pânico costuma criar oportunidades.", "Pergunte o que o preço já reflete.", "Humor do mercado é contexto, não sinal."],
      },
    ],
    sources: [
      { kind: "livro", title: "Desafio aos Deuses: a fascinante história do risco", author: "Peter L. Bernstein" },
      { kind: "livro", title: "A Lógica do Cisne Negro", author: "Nassim Nicholas Taleb" },
      { kind: "livro", title: "O Mais Importante para o Investidor", author: "Howard Marks" },
      { kind: "livro", title: "Investimentos", author: "Zvi Bodie, Alex Kane e Alan J. Marcus" },
      { kind: "instituição", title: "Materiais de gestão de risco", author: "CFA Institute", url: "https://www.cfainstitute.org" },
      B3EDU,
      CVM,
    ],
  },
  {
    id: "economia",
    title: "Economia para investidores",
    level: 1,
    color: "#60a5fa",
    icon: "globe",
    summary: "Inflação, juros, câmbio, contas públicas e ciclos: como a economia chega aos preços dos investimentos.",
    lessons: [
      {
        id: "ec-principios",
        title: "Escassez, incentivos e custo de oportunidade",
        minutes: 5,
        ref: "N. Gregory Mankiw, Introdução à Economia",
        body: [
          "Mankiw abre o seu manual com princípios simples: as pessoas enfrentam trade-offs, o custo de algo é aquilo de que você abre mão para obtê-lo, e as pessoas reagem a incentivos.",
          "Em investimentos, o custo de oportunidade é central: manter dinheiro na poupança custa a diferença para o que ele renderia no Tesouro Selic; comprar uma ação custa o CDI que você deixa de receber com risco baixo.",
          "Por isso, juros altos tornam a renda fixa mais atraente e reduzem o valor que o mercado aceita pagar pelos lucros futuros das empresas.",
        ],
        points: ["Toda escolha tem um custo de oportunidade.", "O CDI é o custo de oportunidade do investidor brasileiro.", "Incentivos explicam o comportamento dos mercados."],
        quiz: {
          q: "Qual é o custo de oportunidade de deixar dinheiro na poupança?",
          options: ["Zero, porque é isenta", "O rendimento que ele teria em uma alternativa segura melhor", "A inflação"],
          answer: 1,
          why: "Custo de oportunidade é o que você deixa de ganhar na melhor alternativa disponível.",
        },
      },
      {
        id: "ec-inflacao",
        title: "Inflação e o regime de metas",
        minutes: 7,
        ref: "Banco Central do Brasil (Copom e Relatório de Política Monetária)",
        body: [
          "Desde 1999, o Brasil adota o regime de metas para a inflação: o Conselho Monetário Nacional fixa a meta (medida pelo IPCA) e o Banco Central usa a Selic para cumpri-la. Desde 2025 a meta é contínua: 3% ao ano, com tolerância de 1,5 ponto para cima ou para baixo, conferida todo mês pelo IPCA acumulado em 12 meses. Se a inflação ficar fora do intervalo por seis meses seguidos, o Banco Central publica uma nota explicando as causas e o que fará (Decreto 12.079/2024).",
          "Quando a inflação ameaça ficar acima da meta, o Copom sobe a Selic: o crédito fica mais caro, o consumo desacelera e os preços sobem menos. Quando a inflação está controlada, há espaço para cortes.",
          "Acompanhe o comunicado e a ata do Copom e o Boletim Focus, que reúne semanalmente as projeções de economistas para inflação, Selic, câmbio e PIB.",
        ],
        points: ["O Banco Central usa a Selic para perseguir a meta de inflação.", "Juros altos esfriam a economia e a inflação.", "O Boletim Focus mostra as expectativas do mercado."],
        quiz: {
          q: "Qual instrumento o Banco Central usa principalmente para controlar a inflação?",
          options: ["A taxa Selic", "O preço da gasolina", "O salário mínimo"],
          answer: 0,
          why: "No regime de metas, a Selic é o principal instrumento de política monetária.",
        },
      },
      {
        id: "ec-fiscal",
        title: "Contas públicas e juros longos",
        minutes: 6,
        ref: "Tesouro Nacional; Olivier Blanchard, Macroeconomia",
        body: [
          "O governo financia seus déficits emitindo títulos. Se a dívida cresce mais rápido que a economia, os investidores exigem juros maiores para emprestar por prazos longos.",
          "Isso aparece nos títulos prefixados e IPCA+ longos: em momentos de dúvida fiscal, suas taxas sobem e os preços caem (marcação a mercado). O dólar e o risco-país costumam subir junto.",
          "Blanchard discute em seu manual como a política fiscal e a monetária interagem: gasto público alto com inflação acima da meta obriga a política monetária a ser mais dura.",
        ],
        points: ["Déficit e dívida em alta elevam os juros longos.", "Dúvida fiscal derruba os preços de títulos longos.", "Política fiscal e monetária se influenciam."],
      },
      {
        id: "ec-cambio",
        title: "Câmbio e setor externo",
        minutes: 6,
        ref: "Banco Central (estatísticas do setor externo)",
        body: [
          "O preço do dólar depende do fluxo de moeda: exportações, importações, investimentos estrangeiros e remessas. O Brasil tem câmbio flutuante, e o Banco Central intervém só para conter movimentos desordenados.",
          "O diferencial de juros entre o Brasil e os EUA influencia o fluxo: juros altos aqui atraem capital e tendem a valorizar o real. Preços de commodities também pesam, porque são grande parte das exportações.",
          "Para o investidor, dólar em alta favorece exportadoras e ativos no exterior e pressiona a inflação; dólar em queda favorece importadoras e empresas endividadas em dólar.",
        ],
        points: ["O câmbio reflete fluxos comerciais e financeiros.", "Diferencial de juros e commodities movem o real.", "O dólar afeta empresas e inflação de formas opostas."],
      },
      {
        id: "ec-ciclos",
        title: "Ciclos econômicos e de crédito",
        minutes: 6,
        ref: "Ray Dalio, Princípios para Navegar Grandes Ciclos de Dívida",
        body: [
          "A economia alterna expansões e recessões. Ray Dalio descreve como o crédito amplia esses ciclos: na expansão, o crédito fácil acelera o consumo e o preço dos ativos; quando a dívida fica pesada, a desalavancagem desacelera tudo.",
          "Cada fase tende a favorecer classes diferentes: no início da recuperação, ações costumam se sair bem; com inflação alta, ativos reais e títulos indexados; em recessões, títulos prefixados longos e caixa.",
          "Ninguém acerta o momento exato das viradas. A lição é manter uma carteira equilibrada para várias fases, em vez de apostar tudo em um cenário.",
        ],
        points: ["Crédito amplia expansões e recessões.", "Cada fase do ciclo favorece classes diferentes.", "Equilíbrio entre classes é mais confiável que prever viradas."],
      },
      {
        id: "ec-indicadores",
        title: "Lendo os principais indicadores",
        minutes: 5,
        ref: "IBGE; Banco Central; FGV",
        body: [
          "IPCA (IBGE): inflação oficial, divulgada mensalmente. PIB (IBGE): atividade econômica, trimestral. Taxa de desemprego (PNAD Contínua, IBGE). IGP-M (FGV): inflação de atacado, usada em aluguéis. IBC-Br (Banco Central): prévia mensal da atividade.",
          "O que move os preços é a surpresa: um IPCA acima do esperado pelo mercado tende a elevar os juros futuros; abaixo, a reduzi-los. Compare sempre o dado com a expectativa (o consenso) divulgada antes.",
          "Na seção Mercado e no Terminal, os números de Selic, CDI, IPCA e câmbio vêm direto das bases oficiais do Banco Central e são atualizados automaticamente.",
        ],
        points: ["Conheça a fonte e a frequência de cada indicador.", "O mercado reage à surpresa, não ao número em si.", "Prefira dados das fontes oficiais."],
      },
    ],
    sources: [
      { kind: "livro", title: "Introdução à Economia", author: "N. Gregory Mankiw" },
      { kind: "livro", title: "Macroeconomia", author: "Olivier Blanchard" },
      { kind: "livro", title: "Princípios para Navegar Grandes Ciclos de Dívida", author: "Ray Dalio" },
      { kind: "instituição", title: "Copom e Boletim Focus", author: "Banco Central do Brasil", url: "https://www.bcb.gov.br/publicacoes/focus" },
      { kind: "instituição", title: "Indicadores IBGE", author: "IBGE", url: "https://www.ibge.gov.br" },
      { kind: "instituição", title: "Dívida pública e resultado fiscal", author: "Tesouro Nacional", url: "https://www.tesourotransparente.gov.br" },
    ],
  },
  {
    id: "analise-acoes",
    title: "Análise de ações: do balanço ao valuation",
    level: 3,
    color: "#4ade80",
    icon: "candles",
    summary: "Demonstrações financeiras, qualidade do negócio, múltiplos, fluxo de caixa descontado e margem de segurança.",
    lessons: [
      {
        id: "aa-demonstracoes",
        title: "As três demonstrações financeiras",
        minutes: 7,
        ref: "CVM (ITR e DFP); B3 Educação",
        body: [
          "Empresas abertas divulgam resultados trimestrais (ITR) e anuais (DFP) na CVM e em seus sites de Relações com Investidores. São três peças principais: DRE (receitas, custos e lucro), balanço patrimonial (bens, dívidas e patrimônio) e demonstração dos fluxos de caixa (DFC).",
          "O lucro pode incluir efeitos contábeis e não recorrentes; o caixa mostra o dinheiro que de fato entrou e saiu. Empresas saudáveis geram caixa operacional compatível com o lucro ao longo dos anos.",
          "Leia também o release de resultados e as notas explicativas, onde ficam detalhes sobre dívidas, contingências e eventos não recorrentes.",
        ],
        points: ["DRE, balanço e fluxo de caixa contam partes diferentes da história.", "Busque os documentos na CVM ou no site de RI.", "Compare lucro com geração de caixa."],
        quiz: {
          q: "Qual demonstração mostra o dinheiro que efetivamente entrou e saiu da empresa?",
          options: ["DRE", "Balanço patrimonial", "Demonstração dos fluxos de caixa"],
          answer: 2,
          why: "A DFC registra entradas e saídas de caixa; a DRE segue o regime de competência.",
        },
      },
      {
        id: "aa-qualidade",
        title: "Qualidade do negócio e vantagens competitivas",
        minutes: 6,
        ref: "Philip Fisher, Ações Comuns, Lucros Extraordinários",
        body: [
          "Philip Fisher propôs avaliar empresas por critérios qualitativos: potencial de crescimento das vendas, margens, pesquisa e desenvolvimento, qualidade e integridade da gestão e relação com funcionários e clientes.",
          "Vantagens competitivas duráveis (marca, escala, custos de troca, efeito de rede, licenças) permitem manter retornos altos sobre o capital por muitos anos. Sem elas, a concorrência tende a reduzir as margens.",
          "Indicadores como ROIC alto e estável, margens consistentes e baixo endividamento costumam ser o reflexo numérico de um bom negócio.",
        ],
        points: ["Avalie gestão, crescimento e margens.", "Vantagens competitivas protegem os retornos.", "ROIC alto e estável é sinal de qualidade."],
      },
      {
        id: "aa-multiplos",
        title: "Múltiplos: usando com cuidado",
        minutes: 6,
        ref: "Aswath Damodaran, Avaliação de Investimentos",
        body: [
          "Múltiplos (P/L, P/VP, EV/EBITDA, dividend yield) comparam o preço com uma medida de resultado. Aswath Damodaran lembra que todo múltiplo embute premissas de crescimento, risco e retorno sobre o capital.",
          "Compare empresas parecidas, no mesmo setor e momento, e com o histórico da própria empresa. Um P/L baixo pode ser oportunidade ou o reflexo de um lucro que vai cair.",
          "Os indicadores de cada ação da sua carteira aparecem em Monte sua carteira, com a fonte e a data de atualização.",
        ],
        points: ["Múltiplos resumem premissas, não as eliminam.", "Compare dentro do setor e com o histórico.", "Barato pode ser armadilha: investigue o porquê."],
      },
      {
        id: "aa-dcf",
        title: "Fluxo de caixa descontado",
        minutes: 8,
        ref: "Aswath Damodaran; Ross, Westerfield e Jaffe",
        body: [
          "O valor de uma empresa é o valor presente do caixa que ela vai gerar no futuro, descontado por uma taxa que reflete o risco (custo de capital). É a base teórica de todo valuation.",
          "O processo: projetar receitas, margens e investimentos; calcular o fluxo de caixa livre de cada ano; estimar um valor terminal; descontar tudo pelo custo de capital (WACC).",
          "Pequenas mudanças na taxa de desconto ou no crescimento terminal mudam muito o resultado. Por isso, faça cenários (pessimista, base, otimista) e trate o valor como uma faixa, não como um número exato.",
        ],
        points: ["Valor = caixa futuro trazido a valor presente.", "A taxa de desconto reflete o risco.", "Use cenários e trabalhe com faixas de valor."],
        quiz: {
          q: "O que acontece com o valor calculado por fluxo de caixa descontado se a taxa de desconto subir?",
          options: ["Sobe", "Cai", "Não muda"],
          answer: 1,
          why: "Uma taxa maior reduz o valor presente dos fluxos futuros.",
        },
      },
      {
        id: "aa-margem",
        title: "Margem de segurança e o Sr. Mercado",
        minutes: 6,
        ref: "Benjamin Graham, O Investidor Inteligente",
        body: [
          "Benjamin Graham, mentor de Warren Buffett, propôs comprar ações só quando o preço estiver bem abaixo do valor estimado: a margem de segurança. Ela protege contra erros de análise e azar.",
          "Graham também criou a alegoria do Sr. Mercado, um sócio que todo dia oferece comprar ou vender a sua parte por preços que variam com o humor dele. Você não é obrigado a aceitar: pode aproveitar quando ele está pessimista demais e ignorá-lo no resto do tempo.",
          "A lição central do livro é distinguir investimento de especulação: investir é, após análise cuidadosa, buscar segurança do principal e um retorno adequado.",
        ],
        points: ["Compre com desconto em relação ao valor estimado.", "O mercado está a seu serviço, não para guiá-lo.", "Investir exige análise; o resto é especulação."],
        quiz: {
          q: "O que Graham chama de margem de segurança?",
          options: ["Ter stop loss", "Comprar bem abaixo do valor estimado", "Diversificar em 20 ações"],
          answer: 1,
          why: "É a diferença entre o valor estimado e o preço pago, que protege contra erros.",
        },
      },
    ],
    sources: [
      { kind: "livro", title: "O Investidor Inteligente", author: "Benjamin Graham" },
      { kind: "livro", title: "Ações Comuns, Lucros Extraordinários", author: "Philip A. Fisher" },
      { kind: "livro", title: "Avaliação de Investimentos", author: "Aswath Damodaran" },
      { kind: "livro", title: "Administração Financeira (Corporate Finance)", author: "Stephen Ross, Randolph Westerfield e Jeffrey Jaffe" },
      { kind: "instituição", title: "Consulta a informações de companhias abertas", author: "CVM", url: "https://www.gov.br/cvm/pt-br" },
      B3EDU,
    ],
  },
  {
    id: "renda-fixa-pratica",
    title: "Renda fixa na prática",
    level: 2,
    color: "#22d3ee",
    icon: "shield",
    summary: "Tesouro Direto, CDB, LCI, LCA, crédito privado, marcação a mercado, escada de vencimentos e impostos.",
    lessons: [
      {
        id: "rf-tesouro",
        title: "Tesouro Direto passo a passo",
        minutes: 6,
        ref: "Tesouro Nacional (Tesouro Direto)",
        body: [
          "O Tesouro Direto permite comprar títulos públicos federais a partir de valores baixos, por meio de uma corretora habilitada. Há custódia da B3 de 0,20% ao ano sobre o valor investido (com isenção para parte do Tesouro Selic, conforme as regras vigentes do programa).",
          "Escolha pelo objetivo: Tesouro Selic para reserva e curto prazo; Prefixado quando você quer travar uma taxa; IPCA+ para objetivos longos com proteção contra a inflação; Renda+ e Educa+ para renda mensal futura.",
          "O Tesouro recompra os títulos diariamente pelo preço de mercado, então há liquidez, mas prefixados e IPCA+ podem valer menos que o aplicado antes do vencimento.",
        ],
        points: ["Compre por uma corretora habilitada.", "Escolha o título pelo objetivo e pelo prazo.", "Liquidez diária não significa preço garantido antes do vencimento."],
      },
      {
        id: "rf-bancarios",
        title: "CDB, LCI, LCA e a garantia do FGC",
        minutes: 6,
        ref: "FGC; ANBIMA",
        body: [
          "CDBs são títulos emitidos por bancos; LCIs e LCAs também, mas lastreadas em crédito imobiliário e do agronegócio, e por isso isentas de IR para pessoa física. Pela Lei 15.588/2026, sancionada em 15/12/2026 e publicada no Diário Oficial em 16/12/2026, LCI, LCA, CRI, CRA e LIG emitidas ou integralizadas a partir de 1º/01/2027 pagam IR de 5% na fonte; os títulos emitidos e integralizados até 31/12/2026 continuam isentos até o vencimento.",
          "Todos contam com o FGC até R$ 250 mil por CPF e por instituição, com teto de R$ 1 milhão a cada 4 anos. Taxas muito acima da média indicam emissores de maior risco: o FGC protege, mas o pagamento pode levar algum tempo em caso de quebra.",
          "Compare sempre pelo rendimento líquido: use a calculadora de equivalência isento × tributado da página Ferramentas.",
        ],
        points: ["LCI e LCA emitidas e integralizadas até 31/12/2026 são isentas de IR para pessoa física; as emitidas ou integralizadas a partir de 2027 pagam 5% (Lei 15.588/2026).", "FGC: R$ 250 mil por CPF por instituição.", "Compare taxas pelo líquido."],
      },
      {
        id: "rf-credito",
        title: "Crédito privado: debêntures, CRI e CRA",
        minutes: 6,
        ref: "ANBIMA; Frank Fabozzi, The Handbook of Fixed Income Securities",
        body: [
          "No crédito privado, você empresta a empresas. A remuneração extra (spread) paga o risco de calote e a menor liquidez. Não há FGC.",
          "Analise o emissor (endividamento, geração de caixa), as garantias, o rating e o prazo. A ANBIMA divulga preços de referência de debêntures, que ajudam a ver se a taxa oferecida está em linha com o mercado.",
          "Diversifique entre vários emissores e limite o peso de cada um. Fundos de crédito privado são uma alternativa para pulverizar o risco, com taxas de administração a considerar.",
        ],
        points: ["Spread maior = risco maior.", "Analise emissor, garantias, rating e prazo.", "Pulverize entre emissores."],
      },
      {
        id: "rf-escada",
        title: "Marcação a mercado e escada de vencimentos",
        minutes: 6,
        ref: "Fabozzi; Tesouro Direto",
        body: [
          "O preço de um título prefixado ou IPCA+ sobe quando os juros do mercado caem e cai quando eles sobem. Quanto mais longo o título (maior a duration), maior a oscilação.",
          "Levar o título ao vencimento garante a taxa contratada, independentemente das oscilações no caminho. Por isso, case o vencimento com a data em que você vai usar o dinheiro.",
          "A escada de vencimentos distribui o dinheiro em títulos que vencem em anos diferentes. Ela reduz o risco de reinvestir tudo de uma vez em um momento de juros baixos e cria liquidez periódica. O Plano de vencimentos, em Monte sua carteira, mostra a sua escada.",
        ],
        points: ["Juros sobem, preço do título cai (e vice-versa).", "No vencimento, vale a taxa contratada.", "Escalone vencimentos para reduzir riscos."],
        quiz: {
          q: "Qual título oscila mais com uma mudança nos juros?",
          options: ["Prefixado de 1 ano", "Prefixado de 10 anos", "Tesouro Selic"],
          answer: 1,
          why: "Títulos mais longos têm duration maior e, por isso, oscilam mais.",
        },
      },
      {
        id: "rf-ir",
        title: "Impostos na renda fixa e em fundos",
        minutes: 5,
        ref: "Receita Federal",
        body: [
          "Na renda fixa tributada, o IR segue a tabela regressiva: 22,5% até 180 dias, 20% de 181 a 360, 17,5% de 361 a 720 e 15% acima de 720 dias, sobre o rendimento. O imposto é retido na fonte no resgate.",
          "Resgates com menos de 30 dias também pagam IOF regressivo sobre o rendimento.",
          "Fundos de renda fixa sofrem o come-cotas em maio e novembro, uma antecipação do IR que reduz a quantidade de cotas; desde 2024, a regra vale também para a maioria dos fundos fechados (Lei 14.754/2023). As regras tributárias mudam com o tempo: confira sempre a legislação vigente na Receita Federal.",
        ],
        points: ["Tabela regressiva de 22,5% a 15%.", "IOF em resgates antes de 30 dias.", "Come-cotas em maio e novembro nos fundos (abertos e, desde 2024, a maioria dos fechados)."],
        quiz: {
          q: "Qual alíquota de IR vale para um CDB resgatado após 800 dias?",
          options: ["15%", "17,5%", "20%"],
          answer: 0,
          why: "Acima de 720 dias, a alíquota é de 15%.",
        },
      },
    ],
    sources: [
      { kind: "instituição", title: "Tesouro Direto", author: "Tesouro Nacional", url: "https://www.tesourodireto.com.br" },
      { kind: "instituição", title: "Fundo Garantidor de Créditos", author: "FGC", url: "https://www.fgc.org.br" },
      ANBIMA,
      { kind: "instituição", title: "Tributação de aplicações financeiras", author: "Receita Federal", url: "https://www.gov.br/receitafederal" },
      { kind: "livro", title: "The Handbook of Fixed Income Securities", author: "Frank J. Fabozzi" },
    ],
  },
  {
    id: "psicologia",
    title: "Psicologia do investidor",
    level: 1,
    color: "#a78bfa",
    icon: "brain",
    summary: "Vieses que custam dinheiro e hábitos que protegem: finanças comportamentais aplicadas.",
    lessons: [
      {
        id: "ps-sistemas",
        title: "Pensamento rápido e devagar",
        minutes: 5,
        ref: "Daniel Kahneman, Rápido e Devagar",
        body: [
          "Daniel Kahneman, Nobel de Economia em 2002, descreve dois modos de pensar: o Sistema 1, rápido, intuitivo e emocional, e o Sistema 2, lento, deliberado e analítico.",
          "Decisões de investimento tomadas no impulso (vender no pânico, comprar a ação que todo mundo comenta) são típicas do Sistema 1.",
          "Criar etapas que forcem o Sistema 2 ajuda: esperar 24 horas antes de uma decisão grande, escrever por que está comprando e consultar a sua política de investimentos.",
        ],
        points: ["Intuição é rápida, mas erra em decisões financeiras.", "Crie atritos antes de decisões grandes.", "Escreva o motivo de cada compra."],
      },
      {
        id: "ps-perda",
        title: "Aversão à perda",
        minutes: 6,
        ref: "Kahneman e Tversky, Teoria da Perspectiva (1979)",
        body: [
          "Na Teoria da Perspectiva, Kahneman e Amos Tversky mostraram que perdas pesam psicologicamente mais do que ganhos do mesmo tamanho: em experimentos, as pessoas exigem um ganho potencial bem maior para aceitar o risco de uma perda.",
          "Isso leva ao efeito disposição: vender rápido o que subiu para garantir o ganho e segurar por tempo demais o que caiu, esperando voltar ao preço de compra.",
          "O preço que você pagou é irrelevante para o futuro do ativo. A pergunta certa é: se eu não tivesse este ativo hoje, compraria pelo preço atual?",
        ],
        points: ["Perdas doem mais que ganhos equivalentes.", "Cuidado com o efeito disposição.", "Decida pelo futuro, não pelo preço de compra."],
        quiz: {
          q: "Segurar uma ação em queda só para não realizar o prejuízo é um exemplo de:",
          options: ["Diversificação", "Efeito disposição / aversão à perda", "Rebalanceamento"],
          answer: 1,
          why: "A aversão à perda faz o investidor evitar realizar prejuízos, mesmo quando a tese mudou.",
        },
      },
      {
        id: "ps-confianca",
        title: "Excesso de confiança e giro da carteira",
        minutes: 5,
        ref: "Barber e Odean, Trading Is Hazardous to Your Wealth (2000)",
        body: [
          "Brad Barber e Terrance Odean analisaram milhares de contas de investidores individuais nos EUA e concluíram que os que mais negociavam tiveram retornos líquidos piores que os que negociavam pouco, principalmente por causa dos custos.",
          "O excesso de confiança faz as pessoas superestimarem a própria capacidade de prever o mercado. Viés de confirmação faz buscar só informações que concordam com a nossa opinião.",
          "Antídotos: registrar as decisões e revisar os acertos e erros, buscar ativamente argumentos contrários e preferir estratégias simples de longo prazo.",
        ],
        points: ["Mais operações costumam significar menos retorno.", "Busque argumentos contrários à sua tese.", "Mantenha um diário de decisões."],
      },
      {
        id: "ps-contabilidade",
        title: "Contabilidade mental",
        minutes: 5,
        ref: "Richard Thaler, Misbehaving",
        body: [
          "Richard Thaler, Nobel de Economia em 2017, descreveu a contabilidade mental: tratamos o dinheiro de forma diferente conforme a origem ou o rótulo, embora todo real valha o mesmo.",
          "Exemplos: gastar sem critério um bônus ou restituição de IR; manter dinheiro na poupança rendendo pouco enquanto paga juros altos no cartão.",
          "Usar contas separadas por objetivo pode ajudar na disciplina, mas avalie o patrimônio como um todo ao decidir onde investir e quais dívidas pagar.",
        ],
        points: ["Todo real vale o mesmo, venha de onde vier.", "Não mantenha dívida cara e aplicação rendendo pouco ao mesmo tempo.", "Olhe o patrimônio como um todo."],
        quiz: {
          q: "Ter R$ 5 mil na poupança e uma dívida de cartão no rotativo é um exemplo de:",
          options: ["Boa diversificação", "Contabilidade mental custosa", "Reserva de emergência adequada"],
          answer: 1,
          why: "Os juros do rotativo superam muito o rendimento da poupança: quitar a dívida rende mais.",
        },
      },
      {
        id: "ps-tempo",
        title: "Tempo, paciência e o que é suficiente",
        minutes: 5,
        ref: "Morgan Housel, A Psicologia Financeira",
        body: [
          "Morgan Housel argumenta que o sucesso financeiro depende mais de comportamento do que de inteligência: saber poupar, ter paciência e evitar erros grandes.",
          "Ele destaca o papel do tempo nos juros compostos e a importância de definir o que é suficiente: correr riscos desnecessários para ganhar mais pode colocar em perigo o que você já tem.",
          "Housel também sugere buscar decisões razoáveis, que você consiga manter, em vez de estratégias matematicamente perfeitas que você abandonaria na primeira crise.",
        ],
        points: ["Comportamento pesa mais que inteligência.", "Tempo é o principal ingrediente dos juros compostos.", "Uma estratégia razoável que você mantém vence a perfeita que você abandona."],
      },
    ],
    sources: [
      { kind: "livro", title: "Rápido e Devagar: duas formas de pensar", author: "Daniel Kahneman" },
      { kind: "artigo", title: "Prospect Theory: An Analysis of Decision under Risk (Econometrica)", author: "Daniel Kahneman e Amos Tversky, 1979" },
      { kind: "artigo", title: "Trading Is Hazardous to Your Wealth (The Journal of Finance)", author: "Brad Barber e Terrance Odean, 2000" },
      { kind: "livro", title: "Misbehaving: a construção da economia comportamental", author: "Richard H. Thaler" },
      { kind: "livro", title: "A Psicologia Financeira", author: "Morgan Housel" },
      CVM,
    ],
  },
  {
    id: "fintech-dados",
    title: "Tecnologia financeira e análise de dados",
    level: 3,
    color: "#818cf8",
    icon: "chip",
    summary: "Pix, Open Finance, tokenização, dados abertos, APIs, backtesting e os limites da IA nas finanças.",
    lessons: [
      {
        id: "ft-infra",
        title: "A infraestrutura do sistema financeiro digital",
        minutes: 7,
        ref: "Banco Central do Brasil (Pix, Open Finance e Drex)",
        body: [
          "O Pix, lançado pelo Banco Central em novembro de 2020, liquida pagamentos em segundos, 24 horas por dia, diretamente nas contas de reservas das instituições no Banco Central. Reduziu custos e ampliou a concorrência nos pagamentos.",
          "O Open Finance permite que o cliente autorize o compartilhamento dos seus dados financeiros entre instituições por APIs padronizadas, com consentimento com prazo e finalidade definidos. Isso viabiliza comparação de ofertas, crédito com base no histórico real e agregadores de investimentos.",
          "O Drex nasceu como a plataforma do Banco Central para ativos tokenizados e liquidação programável, testada em duas fases de piloto com instituições do mercado. Em 2025 o Banco Central revisou o projeto: a primeira entrega passou a focar soluções para registro de garantias de crédito, sem usar blockchain nesse começo. Acompanhe o cronograma oficial no site do Banco Central, porque o desenho ainda está em evolução.",
        ],
        points: ["Pix liquida em tempo real no Banco Central.", "Open Finance funciona por consentimento e APIs padronizadas.", "Tokenização e Drex ainda estão em desenvolvimento."],
        quiz: {
          q: "O compartilhamento de dados no Open Finance depende de quê?",
          options: ["Autorização automática do banco", "Consentimento do cliente, com prazo e finalidade", "Decisão da corretora"],
          answer: 1,
          why: "O cliente consente de forma explícita, pode escolher prazo e finalidade e revogar a qualquer momento.",
        },
      },
      {
        id: "ft-regulacao",
        title: "Regulação: quem fiscaliza o quê",
        minutes: 6,
        ref: "Banco Central; CVM; Lei 14.478/2022; LGPD (Lei 13.709/2018)",
        body: [
          "O Banco Central regula bancos, instituições de pagamento, sociedades de crédito direto (SCD) e, desde o marco legal dos criptoativos (Lei 14.478/2022), as prestadoras de serviços de ativos virtuais. A CVM regula valores mobiliários: ações, fundos, ofertas públicas, plataformas de crowdfunding e tokens que se enquadrem como valores mobiliários.",
          "O sandbox regulatório do Banco Central e o da CVM permitem testar modelos inovadores com regras temporárias e supervisão próxima.",
          "Dados financeiros são dados pessoais protegidos pela LGPD: a coleta exige finalidade definida, base legal e segurança. Antes de usar um app financeiro, verifique a autorização da empresa e a política de privacidade.",
        ],
        points: ["Banco Central: pagamentos, crédito e criptoativos.", "CVM: valores mobiliários e ofertas.", "LGPD protege os seus dados financeiros."],
      },
      {
        id: "ft-dados",
        title: "Fontes de dados abertos e APIs",
        minutes: 7,
        ref: "Banco Central (SGS e Olinda); CVM (Dados Abertos); Tesouro Transparente",
        body: [
          "Profissionais trabalham com dados primários. O Sistema Gerenciador de Séries Temporais (SGS) do Banco Central oferece séries como Selic, CDI e IPCA por API pública; o portal Olinda traz câmbio PTAX e as expectativas do Boletim Focus.",
          "A CVM publica no portal de Dados Abertos as demonstrações financeiras das companhias abertas (ITR e DFP), os informes diários de fundos e os cadastros. O Tesouro Transparente publica preços e taxas históricos do Tesouro Direto.",
          "Para cotações, a B3 é a fonte primária; serviços de terceiros redistribuem os dados com algum atraso. Registre sempre a fonte e o horário de cada número, como a Monixing faz em todas as páginas de mercado.",
        ],
        points: ["Use a fonte primária sempre que possível.", "SGS, Olinda, CVM Dados Abertos e Tesouro Transparente são gratuitos.", "Todo número precisa de fonte e horário."],
        quiz: {
          q: "Onde encontrar as demonstrações financeiras oficiais das companhias abertas em formato de dados?",
          options: ["Redes sociais da empresa", "Portal de Dados Abertos da CVM", "Boletim Focus"],
          answer: 1,
          why: "A CVM publica ITR e DFP das companhias abertas no portal de Dados Abertos.",
        },
      },
      {
        id: "ft-backtest",
        title: "Backtesting e simulação: armadilhas técnicas",
        minutes: 8,
        ref: "Marcos López de Prado, Advances in Financial Machine Learning",
        body: [
          "Backtest é testar uma estratégia com dados do passado. Os erros mais comuns: viés de sobrevivência (usar só as empresas que existem hoje, ignorando as que faliram), viés de antecipação (usar uma informação que ainda não estava disponível na data) e sobreajuste (ajustar parâmetros até o passado parecer perfeito).",
          "Marcos López de Prado mostra que, ao testar muitas variações, alguma vai parecer lucrativa só por acaso. Reserve dados fora da amostra, inclua custos, impostos e liquidez e desconfie de resultados bons demais.",
          "Simulações de Monte Carlo geram milhares de cenários aleatórios a partir de premissas de retorno e volatilidade. Mostram uma faixa de resultados possíveis, e não uma previsão, o que é mais honesto para planejar metas.",
        ],
        points: ["Cuidado com sobrevivência, antecipação e sobreajuste.", "Teste fora da amostra e inclua custos.", "Monte Carlo mostra faixas, não previsões."],
        quiz: {
          q: "Testar uma estratégia só com as ações que fazem parte do índice hoje causa qual viés?",
          options: ["Viés de sobrevivência", "Viés de confirmação", "Nenhum"],
          answer: 0,
          why: "As empresas que saíram do índice ou faliram ficam de fora, e o resultado parece melhor do que seria.",
        },
      },
      {
        id: "ft-ia",
        title: "Inteligência artificial nas finanças: usos e limites",
        minutes: 6,
        ref: "CFA Institute; CVM (alertas ao investidor)",
        body: [
          "Modelos de IA ajudam a resumir relatórios, classificar notícias, detectar fraudes e automatizar cálculos. Modelos de linguagem, porém, podem inventar números com aparência convincente se não estiverem ligados a dados verificados.",
          "Por isso, o FinAgent AI da Monixing busca Selic, CDI, IPCA e cotações em fontes oficiais por ferramentas, faz as contas em código e informa quando um dado não está disponível, em vez de estimar.",
          "Desconfie de robôs que prometem lucros garantidos com IA: a CVM emite alertas frequentes sobre esse tipo de oferta. Nenhum modelo elimina o risco de mercado.",
        ],
        points: ["IA sem dados verificados pode inventar números.", "Cálculos devem ser feitos em código, com fonte.", "Promessa de lucro garantido com robô é sinal de golpe."],
      },
    ],
    sources: [
      { kind: "instituição", title: "Pix, Open Finance e Drex", author: "Banco Central do Brasil", url: "https://www.bcb.gov.br/estabilidadefinanceira/pix" },
      { kind: "instituição", title: "Dados Abertos CVM", author: "CVM", url: "https://dados.cvm.gov.br" },
      { kind: "instituição", title: "Tesouro Transparente", author: "Tesouro Nacional", url: "https://www.tesourotransparente.gov.br" },
      { kind: "livro", title: "Advances in Financial Machine Learning", author: "Marcos López de Prado" },
      { kind: "instituição", title: "Ética e tecnologia em investimentos", author: "CFA Institute", url: "https://www.cfainstitute.org" },
      CVM,
    ],
  },
];

export const LEVEL_ORDER = [1, 2, 3] as const;
