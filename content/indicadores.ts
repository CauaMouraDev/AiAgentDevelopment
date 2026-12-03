export type Indicator = {
  id: string;
  name: string;
  what: string;
  formula?: string;
  example?: string; // sempre hipotético
  read: string;
  caveat?: string;
};

export type IndicatorGroup = { id: string; title: string; intro: string; items: Indicator[] };

export const INDICATOR_GROUPS: IndicatorGroup[] = [
  {
    id: "juros",
    title: "Juros e inflação",
    intro: "A base de tudo: quanto o dinheiro rende com risco baixo (títulos públicos) e quanto ele perde de poder de compra.",
    items: [
      {
        id: "selic",
        name: "Selic",
        what: "Taxa básica de juros da economia, definida pelo Copom a cada 45 dias. Serve de referência para todas as outras taxas.",
        read: "Selic alta favorece a renda fixa pós-fixada e costuma pressionar a bolsa; Selic baixa estimula crédito e renda variável.",
      },
      {
        id: "cdi",
        name: "CDI",
        what: "Taxa dos empréstimos de um dia entre bancos. Anda muito próxima da Selic e é o principal índice da renda fixa pós-fixada.",
        formula: "Rendimento do título = CDI × percentual contratado",
        example: "Exemplo hipotético: com CDI de 10% a.a., um CDB de 110% do CDI rende 11% a.a. bruto.",
        read: "Use o CDI como régua: um investimento que não supera o CDI no longo prazo precisa de outro bom motivo para estar na carteira.",
      },
      {
        id: "ipca",
        name: "IPCA",
        what: "Índice oficial de inflação do Brasil, medido pelo IBGE. Mostra quanto os preços ao consumidor subiram.",
        read: "É a referência para títulos IPCA+ e para calcular a rentabilidade real de qualquer investimento.",
      },
      {
        id: "juro-real",
        name: "Rentabilidade nominal × real",
        what: "Nominal é o quanto o investimento rendeu em reais. Real é o quanto rendeu acima da inflação, ou seja, o ganho de poder de compra.",
        formula: "Real = (1 + nominal) ÷ (1 + inflação) − 1",
        example: "Exemplo hipotético: rendeu 12% com inflação de 5% → real = 1,12 ÷ 1,05 − 1 = 6,67% (e não 7%).",
        read: "Compare investimentos sempre pelo ganho real e líquido de impostos.",
      },
      {
        id: "bruto-liquido",
        name: "Bruto × líquido",
        what: "Bruto é antes de impostos e taxas; líquido é o que efetivamente fica com você.",
        formula: "IR renda fixa: 22,5% (até 180 dias), 20% (até 360), 17,5% (até 720), 15% (acima de 720)",
        example: "Exemplo hipotético: lucro de R$ 1.000 em 1 ano (17,5%) → R$ 825 líquido.",
        read: "LCI, LCA, CRI, CRA e debêntures incentivadas são isentas para pessoa física: compare pelo líquido.",
      },
    ],
  },
  {
    id: "renda-fixa",
    title: "Renda fixa",
    intro: "Títulos em que você empresta dinheiro e sabe a regra de remuneração no momento da compra.",
    items: [
      {
        id: "equivalencia",
        name: "Taxa equivalente (isento × tributado)",
        what: "Converte a taxa de um título isento na taxa que um título tributado precisaria pagar para empatar.",
        formula: "Taxa tributada equivalente = taxa isenta ÷ (1 − alíquota de IR)",
        example: "Exemplo hipotético: LCI de 90% do CDI por 1 ano (17,5%) equivale a um CDB de 90 ÷ 0,825 ≈ 109% do CDI.",
        read: "Se o CDB paga menos que a taxa equivalente, a LCI/LCA rende mais no líquido.",
      },
      {
        id: "marcacao",
        name: "Marcação a mercado",
        what: "Atualização diária do preço de um título conforme as taxas de juros do mercado.",
        read: "Prefixados e IPCA+ podem ter valor negativo se vendidos antes do vencimento quando os juros sobem. Levados ao vencimento, pagam a taxa contratada.",
        caveat: "Títulos longos oscilam mais: não use para a reserva de emergência.",
      },
      {
        id: "fgc",
        name: "FGC",
        what: "Fundo Garantidor de Créditos: cobre até R$ 250 mil por CPF por instituição (teto global de R$ 1 milhão a cada 4 anos) em CDB, LCI, LCA, LC.",
        read: "Tesouro Direto não tem FGC: o risco é do governo federal. Debêntures, CRI e CRA não têm FGC.",
      },
    ],
  },
  {
    id: "acoes",
    title: "Ações",
    intro: "Indicadores de valuation, rentabilidade e endividamento. Nenhum indicador isolado diz se uma ação é boa.",
    items: [
      {
        id: "pl",
        name: "P/L (Preço / Lucro)",
        what: "Quantos anos de lucro atual seriam necessários para 'pagar' o preço da ação.",
        formula: "P/L = Preço da ação ÷ Lucro por ação (LPA)",
        example: "Exemplo hipotético: ação a R$ 30 com LPA de R$ 3 → P/L = 10.",
        read: "P/L baixo pode indicar ação barata ou um lucro que o mercado espera cair. Compare com empresas do mesmo setor e com o histórico.",
        caveat: "Lucros não recorrentes distorcem o P/L. Empresas com prejuízo têm P/L negativo, que não deve ser comparado.",
      },
      {
        id: "pvp",
        name: "P/VP (Preço / Valor Patrimonial)",
        what: "Compara o preço de mercado com o patrimônio líquido contábil por ação.",
        formula: "P/VP = Preço ÷ (Patrimônio líquido ÷ número de ações)",
        read: "P/VP < 1: a bolsa avalia a empresa abaixo do valor contábil. Muito usado para bancos. Empresas de serviços e tecnologia costumam ter P/VP alto.",
      },
      {
        id: "lpa",
        name: "LPA (Lucro por ação)",
        what: "Parcela do lucro líquido que cabe a cada ação.",
        formula: "LPA = Lucro líquido ÷ número de ações",
        read: "Observe a tendência ao longo dos anos: LPA crescente de forma consistente é um bom sinal.",
      },
      {
        id: "roe",
        name: "ROE (Retorno sobre o patrimônio)",
        what: "Quanto de lucro a empresa gera para cada real de patrimônio dos acionistas.",
        formula: "ROE = Lucro líquido ÷ Patrimônio líquido",
        example: "Exemplo hipotético: lucro de R$ 200 mi e patrimônio de R$ 1 bi → ROE = 20%.",
        read: "ROE alto e estável indica eficiência. Compare com o custo de capital (no Brasil, use o CDI como referência mínima).",
        caveat: "Endividamento elevado infla o ROE.",
      },
      {
        id: "dy",
        name: "Dividend Yield (DY)",
        what: "Proventos pagos nos últimos 12 meses em relação ao preço atual.",
        formula: "DY = Proventos por ação em 12 meses ÷ Preço atual",
        read: "Útil para quem busca renda, mas olhe a recorrência: um dividendo extraordinário infla o DY de um ano só.",
        caveat: "DY alto pode vir de uma queda forte do preço - investigue o motivo.",
      },
      {
        id: "ev-ebitda",
        name: "EV/EBITDA",
        what: "Valor da firma (valor de mercado + dívida líquida) dividido pela geração de caixa operacional.",
        formula: "EV/EBITDA = (Valor de mercado + Dívida líquida) ÷ EBITDA",
        read: "Considera a dívida, por isso é melhor que o P/L para comparar empresas com estruturas de capital diferentes.",
      },
      {
        id: "divida",
        name: "Dívida líquida / EBITDA",
        what: "Em quantos anos a empresa pagaria a dívida líquida com sua geração de caixa operacional.",
        formula: "Dívida líquida ÷ EBITDA",
        read: "Em geral, abaixo de 2x é confortável e acima de 3x exige atenção - mas setores como energia e saneamento operam com mais dívida.",
      },
      {
        id: "margem",
        name: "Margem líquida",
        what: "Quanto de cada real vendido vira lucro.",
        formula: "Margem líquida = Lucro líquido ÷ Receita líquida",
        read: "Compare dentro do setor: varejo tem margens baixas; software e bolsas, altas.",
      },
      {
        id: "payout",
        name: "Payout",
        what: "Percentual do lucro distribuído aos acionistas como dividendos e JCP.",
        formula: "Payout = Proventos ÷ Lucro líquido",
        read: "Payout alto agrada quem quer renda; payout baixo pode significar reinvestimento para crescer. Payout acima de 100% não é sustentável.",
      },
    ],
  },
  {
    id: "fiis",
    title: "Fundos imobiliários (FIIs)",
    intro: "FIIs distribuem renda mensal, isenta de IR para pessoa física (cumpridas as regras). Os indicadores ajudam a separar renda sustentável de armadilhas.",
    items: [
      {
        id: "pvp-fii",
        name: "P/VP do FII",
        what: "Compara a cotação com o valor patrimonial da cota (valor dos imóveis/títulos do fundo).",
        formula: "P/VP = Cotação ÷ Valor patrimonial por cota",
        read: "Abaixo de 1, a cota negocia com desconto ao patrimônio. Em FIIs de papel, P/VP muito abaixo de 1 pode indicar risco de crédito na carteira.",
      },
      {
        id: "dy-fii",
        name: "Dividend Yield do FII",
        what: "Rendimentos distribuídos em 12 meses sobre a cotação.",
        read: "Compare com o CDI e com títulos IPCA+ (que são o 'concorrente' de menor risco). FIIs de papel atrelados ao CDI tendem a pagar mais quando os juros sobem.",
      },
      {
        id: "vacancia",
        name: "Vacância física e financeira",
        what: "Física: percentual da área não alugada. Financeira: percentual da receita potencial que não está sendo recebida (inclui inadimplência e carências).",
        read: "Vacância alta e crescente reduz rendimentos. Olhe a qualidade e a localização dos imóveis.",
      },
      {
        id: "cap-rate",
        name: "Cap rate",
        what: "Retorno anual do aluguel sobre o valor do imóvel.",
        formula: "Cap rate = Receita anual de aluguel ÷ Valor do imóvel",
        read: "Ajuda a comparar se o fundo está pagando caro ou barato pelos imóveis que compra.",
      },
      {
        id: "liquidez",
        name: "Liquidez diária",
        what: "Volume médio negociado por dia na bolsa.",
        read: "Baixa liquidez dificulta comprar e vender sem mexer no preço.",
      },
    ],
  },
  {
    id: "cripto",
    title: "Criptoativos",
    intro: "Ativos de altíssima volatilidade. Se fizerem parte da carteira, devem ter peso pequeno.",
    items: [
      {
        id: "market-cap",
        name: "Capitalização de mercado",
        what: "Preço × quantidade de moedas em circulação.",
        read: "Indica o tamanho do projeto. Projetos pequenos tendem a ser mais voláteis e arriscados.",
      },
      {
        id: "dominancia",
        name: "Dominância do Bitcoin",
        what: "Participação do Bitcoin no valor total do mercado cripto.",
        read: "Dominância subindo costuma indicar aversão a risco dentro do mercado cripto.",
      },
      {
        id: "custodia",
        name: "Custódia",
        what: "Quem guarda as chaves privadas: você (carteira própria), uma exchange ou um ETF regulado.",
        read: "Exchanges têm risco de contraparte. ETFs negociados na B3 simplificam custódia e declaração de IR.",
      },
    ],
  },
  {
    id: "carteira",
    title: "Risco e carteira",
    intro: "Indicadores para avaliar a carteira como um todo, e não cada ativo isoladamente.",
    items: [
      {
        id: "volatilidade",
        name: "Volatilidade",
        what: "Desvio-padrão dos retornos: o quanto o preço oscila em torno da média.",
        read: "Maior volatilidade = maior incerteza no curto prazo. Ajuste a exposição ao seu prazo e tolerância.",
      },
      {
        id: "drawdown",
        name: "Drawdown máximo",
        what: "A maior queda do pico ao vale em um período.",
        example: "Exemplo hipotético: carteira foi de R$ 100 mil a R$ 70 mil antes de se recuperar → drawdown de 30%.",
        read: "Pergunte-se: eu aguentaria passar por essa queda sem vender?",
      },
      {
        id: "sharpe",
        name: "Índice de Sharpe",
        what: "Retorno acima da taxa livre de risco por unidade de volatilidade.",
        formula: "Sharpe = (Retorno − CDI) ÷ Volatilidade",
        read: "Quanto maior, melhor o retorno ajustado ao risco. Útil para comparar fundos com estratégias parecidas.",
      },
      {
        id: "correlacao",
        name: "Correlação e diversificação",
        what: "Mede se dois ativos costumam subir e cair juntos (vai de −1 a +1).",
        read: "Combinar ativos com correlação baixa reduz as oscilações da carteira sem necessariamente reduzir o retorno.",
      },
      {
        id: "rebalanceamento",
        name: "Rebalanceamento",
        what: "Voltar periodicamente aos percentuais-alvo de cada classe.",
        read: "Força a disciplina de vender o que subiu demais e comprar o que ficou para trás. Pode ser feito com os novos aportes.",
      },
    ],
  },
];
