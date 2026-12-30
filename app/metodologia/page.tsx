import type { Metadata } from "next";
import Link from "next/link";
import { getMacroIndicators } from "@/lib/market";
import { TAX_RULES } from "@/lib/tax-rules";

const dmy = (s: string) => s.split("-").reverse().join("/");

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Fontes de dados e metodologia",
  description: "De onde vem cada número da Monixing, com que frequência é atualizado, as fórmulas financeiras, as regras de imposto, as premissas dos simuladores, os índices próprios e o uso de inteligência artificial.",
};

type Src = { dado: string; fonte: string; url: string; freq: string; atraso: string };
const FONTES: Src[] = [
  { dado: "Selic meta", fonte: "Banco Central, SGS 432", url: "https://www3.bcb.gov.br/sgspub", freq: "a cada reunião do Copom", atraso: "publicada no dia útil seguinte à decisão" },
  { dado: "CDI anualizado (base 252)", fonte: "Banco Central, SGS 4389", url: "https://www3.bcb.gov.br/sgspub", freq: "diária (consultada a cada 15 min)", atraso: "dado do dia útil anterior" },
  { dado: "CDI acumulado no mês (Raio-X)", fonte: "Banco Central, SGS 4391", url: "https://www3.bcb.gov.br/sgspub", freq: "mensal (mês corrente parcial é descartado)", atraso: "mês anterior fechado" },
  { dado: "IPCA acumulado em 12 meses", fonte: "Banco Central, SGS 13522 (dado do IBGE)", url: "https://www.ibge.gov.br/explica/inflacao.php", freq: "mensal", atraso: "cerca de 10 dias após o mês" },
  { dado: "IPCA mensal (máquina do tempo)", fonte: "Banco Central, SGS 433 (dado do IBGE)", url: "https://www3.bcb.gov.br/sgspub", freq: "mensal", atraso: "cerca de 10 dias após o mês" },
  { dado: "Poupança", fonte: "Banco Central, SGS 195", url: "https://www3.bcb.gov.br/sgspub", freq: "diária (rendimento do período mensal)", atraso: "dia útil anterior" },
  { dado: "Dólar: PTAX e série histórica", fonte: "Banco Central, PTAX (Olinda) e SGS 1", url: "https://www.bcb.gov.br/estabilidadefinanceira/historicocotacoes", freq: "boletins ao longo do dia", atraso: "PTAX do dia fecha às 13h" },
  { dado: "Dólar e euro à vista", fonte: "Yahoo Finance (USDBRL=X, EURBRL=X)", url: "https://finance.yahoo.com", freq: "a cada 5 s", atraso: "cotação de mercado, não oficial" },
  { dado: "Ações, FIIs, ETFs, BDRs e Ibovespa: preço e variação", fonte: "B3 via Yahoo Finance", url: "https://finance.yahoo.com", freq: "a cada 5 s no site", atraso: "15 minutos (dado gratuito da B3); sempre com o horário do último negócio" },
  { dado: "IFIX (índice de fundos imobiliários)", fonte: "B3, serviço público de cotações (reserva: Yahoo Finance, IFIX.SA)", url: "https://www.b3.com.br/pt_br/market-data-e-indices/indices/indices-de-segmentos-e-setoriais/indice-de-fundos-de-investimentos-imobiliarios-ifix.htm", freq: "a cada 15 s", atraso: "15 minutos (dado gratuito da B3), com o horário informado pela B3" },
  { dado: "Curva de juros futuros (contratos DI1)", fonte: "B3, serviço público de cotações", url: "https://www.b3.com.br/pt_br/produtos-e-servicos/negociacao/juros/futuro-de-taxa-media-de-depositos-interfinanceiros-de-um-dia.htm", freq: "a cada 15 s", atraso: "15 minutos; contrato sem negócio no dia aparece com o ajuste do pregão anterior, marcado" },
  { dado: "Lista completa de ativos da B3, setor e valor de mercado", fonte: "brapi.dev", url: "https://brapi.dev", freq: "a cada 3 h (limite do plano gratuito)", atraso: "variação da lista pode ser de horas atrás: nas telas, preço e variação vêm da fonte acima quando disponível" },
  { dado: "Indicadores fundamentalistas e proventos", fonte: "Fundamentus (dados das demonstrações entregues à CVM)", url: "https://www.fundamentus.com.br", freq: "a cada 6 h", atraso: "último balanço divulgado; a ficha avisa quando o dado é antigo" },
  { dado: "Dividendos por data ex", fonte: "Yahoo Finance", url: "https://finance.yahoo.com", freq: "a cada 6 h", atraso: "conferir com o aviso oficial da empresa (RI/CVM)" },
  { dado: "Tesouro Direto: taxas e preços", fonte: "Tesouro Direto (vitrine) e Tesouro Transparente (fechamento)", url: "https://www.tesourodireto.com.br/titulos/precos-e-taxas.htm", freq: "ao longo do dia", atraso: "título fora da vitrine aparece com o último fechamento e aviso" },
  { dado: "Debêntures: taxa indicativa", fonte: "ANBIMA, mercado secundário de debêntures", url: "https://www.anbima.com.br/informacoes/merc-sec-debentures/", freq: "diária", atraso: "fechamento do dia útil anterior" },
  { dado: "Criptoativos na faixa de cotações (BTC, ETH, SOL)", fonte: "Binance, pares em reais (fluxo público)", url: "https://www.binance.com", freq: "tempo real, a cada negócio", atraso: "preço da última negociação na Binance; variação de 24 h móveis" },
  { dado: "Criptoativos: listas, gráficos e valor de mercado", fonte: "CoinGecko", url: "https://www.coingecko.com", freq: "a cada 20 s a 1 min", atraso: "preço agregado de várias corretoras; usado também se a Binance não responder" },
  { dado: "Medo e ganância EUA e cripto", fonte: "CNN Business e Alternative.me", url: "https://edition.cnn.com/markets/fear-and-greed", freq: "diária", atraso: "índices de terceiros, citados com a fonte" },
  { dado: "Notícias", fonte: "Feeds públicos de veículos (InfoMoney, Bloomberg Línea, Google Notícias)", url: "https://news.google.com", freq: "5 min (veículos) e 30 min (Google Notícias)", atraso: "link e data da fonte original em cada notícia" },
  { dado: "IPCA-15, INPC e IGP-M (painel macro)", fonte: "Banco Central, SGS 7478, 188 e 189", url: "https://www3.bcb.gov.br/sgspub", freq: "mensal; 12 meses = produto das variações", atraso: "mês anterior" },
  { dado: "TR mensal", fonte: "Banco Central, SGS 7811", url: "https://www3.bcb.gov.br/sgspub", freq: "mensal", atraso: "publicada no início do mês" },
  { dado: "Desemprego (PNAD Contínua)", fonte: "Banco Central, SGS 24369 (dado do IBGE)", url: "https://www.ibge.gov.br/estatisticas/sociais/trabalho.html", freq: "trimestre móvel, mensal", atraso: "cerca de 1 mês" },
  { dado: "PIB trimestral e acumulado em 12 meses", fonte: "Banco Central, SGS 22109 (dessazonalizado), 22099 e 4380", url: "https://www3.bcb.gov.br/sgspub", freq: "trimestral / mensal", atraso: "cerca de 2 meses após o trimestre" },
  { dado: "Projeções de mercado", fonte: "Banco Central, Boletim Focus (medianas)", url: "https://www.bcb.gov.br/publicacoes/focus", freq: "semanal", atraso: "publicado às segundas-feiras" },
];

const F = ({ children }: { children: React.ReactNode }) => <code className="formula">{children}</code>;

export default async function MetodologiaPage() {
  const macro = await getMacroIndicators().catch(() => null);
  const ref = (r: { ok: boolean; data?: { value: number; referenceDate: string } } | undefined) =>
    r && r.ok && r.data ? `${r.data.value.toFixed(2).replace(".", ",")}% (referência ${r.data.referenceDate})` : "indisponível agora";

  return (
    <>
      <section className="page-head">
        <div className="container">
          <span className="eyebrow">Transparência</span>
          <h1>Fontes de dados e metodologia</h1>
          <p className="lead">Cada número da Monixing vem de uma fonte identificada ou de uma conta documentada aqui. Quando uma fonte cai, o site avisa; nunca troca o dado por um número inventado.</p>
          <p className="dim">Erros encontrados, correções e testes: <Link href="/auditoria">Auditoria financeira</Link>.</p>
          <p className="dim">Agora: Selic {ref(macro?.selic)} · CDI {ref(macro?.cdi)} · IPCA 12 meses {ref(macro?.ipca12m)} · Banco Central</p>
        </div>
      </section>

      <section className="section-tight">
        <div className="container prose legal card">
          <h2 id="fontes">1. Fontes, frequência e atrasos</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Fontes de dados">
            <table>
              <thead><tr><th>Dado</th><th>Fonte</th><th>Atualização</th><th>Atraso conhecido</th></tr></thead>
              <tbody>
                {FONTES.map((f) => (
                  <tr key={f.dado}><td>{f.dado}</td><td><a href={f.url} target="_blank" rel="noopener noreferrer">{f.fonte}</a></td><td>{f.freq}</td><td className="dim">{f.atraso}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>Estados mostrados nas telas: <strong>ao vivo/atraso de 15 min</strong> (com o horário do último negócio, nunca o horário da consulta), <strong>último fechamento</strong>, <strong>cópia salva</strong> (quando a fonte não respondeu e mostramos a última leitura válida, com a data) e <strong>indisponível</strong>. Falha de fonte nunca vira preço zero. As taxas de referência usadas para preencher simuladores quando o Banco Central não responde aparecem rotuladas como “valor de referência”.</p>

          <h2 id="formulas">2. Fórmulas financeiras</h2>
          <p>Todas as ferramentas e o FinAgent AI usam o mesmo motor (<code>lib/finance.ts</code> e <code>lib/tools.ts</code>), coberto por testes automáticos com cenários de referência.</p>
          <ul>
            <li>Taxa mensal equivalente: <F>(1 + i_anual)^(1/12) − 1</F>; diária útil: <F>(1 + i_anual)^(1/252) − 1</F>; anual: <F>(1 + i_mensal)^12 − 1</F>.</li>
            <li>Juros compostos com aportes no fim do mês: <F>VF = VP·(1+i)^n + PMT·((1+i)^n − 1)/i</F>.</li>
            <li>Rentabilidade real (Fisher): <F>(1 + nominal)/(1 + inflação) − 1</F>; IPCA+: <F>(1 + IPCA)·(1 + taxa real) − 1</F>.</li>
            <li>Rentabilidade acumulada: <F>Π(1 + r_t) − 1</F> (geométrica); anualizada: <F>(VF/VP)^(1/anos) − 1</F>.</li>
            <li id="cdi">Percentual do CDI: o percentual incide sobre a taxa DI <em>diária</em>: <F>montante = capital·(1 + ((1+CDI)^(1/252) − 1)·%CDI)^dias_úteis</F>. Ex.: 110% de um CDI de 13,65% = 15,11% a.a. (e não 13,65% × 1,10 = 15,015%). Sem datas reais, dias úteis = dias corridos × 252/365.</li>
            <li id="renda-fixa">Equivalência CDB × LCI/LCA: igualamos os rendimentos <em>líquidos</em> após a capitalização diária: <F>%CDB = ((1 + líquido_LCI/((1−IR)(1−IOF)))^(1/du) − 1)/CDI_diário</F>. Ex.: LCI de 90% do CDI, CDI 13,65%, 1 ano → CDB de 107,83% (a aproximação 90%/(1−17,5%) = 109,1% superestima).</li>
            <li id="resgate">Resgate parcial com vários aportes: cada aporte é um lote com data e custo próprios. A parte resgatada de cada lote leva o custo proporcional; IR e IOF incidem só sobre o rendimento dessa parte, pela idade do lote (dias corridos). A ordem pode ser dos mais antigos primeiro (FIFO) ou proporcional. Pedido em valor líquido: buscamos o bruto por bisseção. A taxa de empate CDB × LCI com custo anual também é resolvida por bisseção, com datas e dias úteis reais; quando nenhuma taxa entre 0% e 500% do CDI empata, dizemos isso em vez de mostrar um número.</li>
            <li id="avista-parcelado">À vista × parcelado: valor presente de cada parcela descontado pelo rendimento líquido da aplicação até o vencimento, com IR pelo prazo de cada parcela. O veredito, a régua e a tabela detalhada usam a mesma conta com datas reais (desde 30/12/2026; antes o veredito usava meses médios de 30 dias e podia mostrar uma vantagem um pouco diferente da tabela): cada vencimento vai para o próximo dia útil, o rendimento conta dias úteis (252 por ano, feriados nacionais calculados por regra) e cada resgate paga IOF (se tiver menos de 30 dias) e IR pelos dias corridos. Também mostra a entrada, o cashback na 1ª fatura e o CDI de equilíbrio, que é a taxa em que reservar o dinheiro custa o mesmo que pagar à vista.</li>
            <li id="financiamento">Financiamento: Price <F>PMT = PV·i/(1 − (1+i)^−n)</F>; SAC amortização constante <F>PV/n</F>; CET pela TIR dos fluxos efetivamente pagos.</li>
            <li id="preco-justo">Preço justo: Graham <F>√(22,5·LPA·VPA)</F> (só com LPA e VPA positivos); Bazin <F>dividendos anuais / yield exigido</F>; Gordon <F>D1/(k − g)</F> (só com k &gt; g). São referências de método, não valor intrínseco definitivo.</li>
            <li id="dcf">DCF (FCFF em dois estágios): valor presente dos fluxos projetados + valor terminal <F>FCF_n·(1+g)/(WACC − g)</F>, menos dívida líquida, dividido pelas ações. Bloqueado quando g ≥ taxa de desconto.</li>
            <li id="marcacao">Marcação a mercado: preço = soma dos fluxos descontados; duration de Macaulay, modificada <F>D/(1+y)</F> e convexidade; variação exata pela reprecificação.</li>
            <li id="cupons">Tesouro com cupons e renda mensal: datas dos cupons contadas de 6 em 6 meses para trás a partir do vencimento (NTN-F: 10% a.a. = 4,8809% por semestre; NTN-B: 6% a.a. = 2,9563% por semestre sobre o valor corrigido pelo IPCA); Renda+ com 240 e Educa+ com 60 parcelas mensais, a última no vencimento publicado (15/12). Pagamento em dia não útil vai para o próximo dia útil. Preço <F>Σ fluxo ÷ (1 + taxa)^(DU/252)</F>; IPCA projetado constante. IR estimado por pagamento: cada fluxo é um lote com custo igual ao seu valor presente na compra, tributado pela tabela regressiva do prazo; a apuração oficial pode diferir. Sem taxa de custódia da B3.</li>
            <li id="curva">Curva de juros: inflação implícita <F>(1 + pré)/(1 + IPCA+ real) − 1</F> entre títulos de prazo parecido do Tesouro Direto (não é a curva de juros futuros da B3) e taxa a termo <F>((1+r2)^t2/(1+r1)^t1)^(1/(t2−t1)) − 1</F>.</li>
            <li id="renda-passiva">Renda passiva: perpetuidade com juro real mensal <F>renda/i_real_mensal</F>; consumo do patrimônio por N anos pelo valor presente da anuidade.</li>
            <li id="monte-carlo">Monte Carlo: retornos mensais lognormais com retorno real e volatilidade informados, semente fixa (resultados reproduzíveis), percentis 10/50/90, probabilidade de atingir a meta e de terminar abaixo do aportado. No modo avançado: até 10.000 trajetórias e carteira com três classes, choques normais correlacionados pela fatoração de Cholesky da matriz de correlação e rebalanceamento mensal aos pesos informados; volatilidade da carteira <F>√(Σ wᵢ wⱼ σᵢ σⱼ ρᵢⱼ)</F>. Convergência: intervalo de 95% da probabilidade (±1,96·√(p(1−p)/N)) e comparação com metade das trajetórias. Retornos, volatilidades e correlações são premissas editáveis, não previsões.</li>
            <li id="risco">Gestão de risco: tamanho da posição = risco em R$ / distância até o stop; o stop não garante a perda máxima (há gaps e slippage).</li>
            <li id="desempenho">Raio-X: retornos capitalizados geometricamente; benchmark = CDI realizado de cada mês (SGS 4391) no período informado; Sharpe e Sortino sobre o excesso mensal ao CDI, anualizados por √12; VaR e CVaR históricos de 95%.</li>
          </ul>

          <h2 id="impostos">3. Regras tributárias usadas</h2>
          <p>A regra que vale é a da data do fato (emissão do título, resgate ou venda), não a de hoje. O capital aplicado nunca é tributado; na renda fixa a ordem é bruto → IOF → IR sobre (bruto − IOF) → líquido.</p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Regras tributárias por vigência">
            <table>
              <thead><tr><th>Aplicação</th><th>Regra usada</th><th>Vigência</th><th>Norma</th></tr></thead>
              <tbody>
                {TAX_RULES.map((r) => (
                  <tr key={r.id}><td>{r.subject}</td><td>{r.rule}</td><td>{r.from || r.to ? `${r.basis} ${r.to ? `até ${dmy(r.to)}` : `a partir de ${dmy(r.from!)}`}` : "em vigor"}</td><td className="dim">{r.law}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="dim">Conferência: regras confirmadas em mais de uma fonte pública em 22/12/2026; ainda não lemos o texto oficial consolidado de cada norma. A Receita Federal ainda vai regulamentar a Lei 15.588/2026. Confirme com um contador antes de pagar imposto.</p>
          <p id="ir-bolsa">IR da bolsa, mês a mês: <F>base = max(0, lucro tributável − prejuízo acumulado da mesma gaveta)</F>, com três gavetas separadas (operações comuns, day trade, FII/Fiagro). O lucro isento em ações não gasta prejuízo guardado. O IR retido na fonte pela corretora não entra na conta.</p>

          <h2 id="proprios">4. Índices próprios da Monixing (não são indicadores oficiais)</h2>
          <ul>
            <li id="termometro"><strong>Termômetro B3 (medo e ganância brasileiro):</strong> média simples de até 6 componentes de 0 a 100: momento do Ibovespa (distância à média de 125 pregões; ±8% = 0/100), força do preço (posição na faixa de 52 semanas), volatilidade (20 pregões contra a do ano; razão 1,5 = 0), bolsa × renda fixa (retorno de 20 pregões menos o CDI do período; ±6% = 0/100), amplitude (fração de altas entre as ações com volume acima de 500 mil) e dólar (variação em ~20 pregões; +5% = 0). Precisa de pelo menos 3 componentes com dados. É uma leitura de sentimento, não um sinal de compra ou venda.</li>
            <li><strong>Índice FYP (Fix your pocket), finanças pessoais e da família:</strong> 0 a 100 = sobra do mês (25 pontos; 20% da renda = nota máxima) + reserva de emergência (25; 6 meses de gastos essenciais e parcelas, +1 mês por dependente até 12) + peso das dívidas (25; parcelas até 10% da renda = máximo, 35% = zero, ×0,6 se houver dívida acima de 4% ao mês) + custos fixos (15; até 50% da renda = máximo, 80% = zero) + metas com plano (10). Saldo do mês = renda − gastos − parcelas de dívidas (cada valor contado uma vez).</li>
            <li><strong>Índice FYP, empresa:</strong> margem de lucro (25; 15% = máximo) + folga sobre o ponto de equilíbrio (20; 30% = máximo) + caixa de giro (25; 3 meses de custos = máximo) + ciclo financeiro (15; 0 dia = máximo, 45 = zero) + separação PF × PJ (15).</li>
            <li><strong>Índice FYP da carteira:</strong> aderência da alocação ao perfil (desvios por classe e bandas de tolerância), risco estimado contra o do perfil, concentração (maior posição e número efetivo de ativos) e crédito (limite do FGC por emissor e crédito privado sem garantia). As carteiras-modelo são exemplos educacionais.</li>
          </ul>

          <h2 id="ia">5. Inteligência artificial (FinAgent AI)</h2>
          <p>O FinAgent consulta as mesmas fontes acima e faz as contas com as mesmas funções das ferramentas (cálculo determinístico em código); o modelo de linguagem só redige a explicação, que deve citar a conta executada, as premissas, a fonte e a data. Pode errar: confira números importantes nas ferramentas e na fonte original. Não é recomendação individual de investimento.</p>

          <h2 id="limites">6. Limitações conhecidas</h2>
          <ul>
            <li>Simulações supõem CDI, Selic e IPCA constantes: são premissas, não previsões.</li>
            <li>Sem datas reais, dias úteis são aproximados por 252/365 dos dias corridos; feriados não entram nessa aproximação.</li>
            <li>Ofertas de CDB, LCI e LCA de bancos não têm fonte pública consolidada: aparecem só as cadastradas pela equipe com data e fonte, e o simulador permite avaliar uma oferta recebida.</li>
            <li>Relógio das bolsas: feriados de Tóquio e Hong Kong só incluem o fim de ano; sessões extraordinárias não são previstas.</li>
          </ul>
          <p className="dim">Dúvidas ou erro encontrado? Veja os <Link href="/termos">Termos de Uso</Link> e fale com a equipe.</p>
        </div>
      </section>
    </>
  );
}
