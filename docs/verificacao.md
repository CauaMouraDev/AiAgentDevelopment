# Verificação e rastreabilidade — Monixing

Registro vivo das correções pedidas em "Instruções para corrigir, ampliar e validar o produto" (21/12/2026).
Cada linha diz o que foi observado, a causa confirmada, onde foi corrigido, qual teste cobre e o que falta.

**Estados:** ✅ corrigido e testado · ☑️ verificado sem alteração · 🟡 parcial · ⛔ bloqueado · ⏳ pendente.
**Ambiente:** implementação **local** (branch `claude/zen-knuth-viviyw`). Nada desta rodada foi publicado em produção.

## Versão inicial e execução

| Item | Valor |
|---|---|
| Commit base | `eaefeca` (main, 21/12/2026) |
| Suíte antes | `npm test`: 49 testes, 49 aprovados |
| Suíte depois | `npm run test:report`: resultado gravado em `content/test-report.json` (lido pelo /auditoria) |
| Tipos | `npm run typecheck` (tsc --noEmit): sem erros |
| Build | `npm run build`: concluído |
| Testes com rede | separados: `scripts/finagent-eval.mjs` (precisa do site no ar e da chave de IA) |

Comandos para reproduzir:

```bash
npm ci
npm run typecheck
npm test
npm run test:report
npm run build
```

## P0 — FinAgent × calculadora

| # | Rota | Observado | Causa confirmada | Arquivos | Teste | Estado | Pendência |
|---|---|---|---|---|---|---|---|
| P0-1 | /agente × /ferramentas | Chat R$ 12.744,18; calculadora R$ 12.763,38 para "R$ 10 mil, CDB 110% do CDI, 2 anos" | O modelo converteu 110% do CDI em 13,65% × 1,10 = 15,015% a.a. e chamou `calcular_juros_compostos`: 10.000 × 1,15015² = 13.228,45; IR 15% → 12.744,18 (reproduzido à mão). A convenção correta é o % sobre o DI diário: (1 + 1,1·d)^504 | `lib/rf-core.ts` (núcleo único), `lib/agent/tools.ts` (`simular_renda_fixa`), `lib/agent/intent-rf.ts`, `lib/agent/run.ts`, `lib/tools.ts` | `tests/rf-core.test.ts` | ✅ | Paráfrases com o modelo real: ver P0-4 |
| P0-2 | /agente | Mistura de 720 dias com prazo acima de 720 | "2 anos" virava 24 × 30 = 720 dias (IR 17,5%) em vez de 730 (IR 15%) | `lib/rf-core.ts` (`resolveTerm`): anos/meses mantêm a unidade; convenção simplificada anunciada (2 anos = 504 DU / 730 corridos) ou datas reais (21/12/2028 = 731 corridos) | `rf-core.test.ts` (faixas 179–181, 359–361, 719–721; calendário 29/02/2028) | ✅ | — |
| P0-3 | /agente | Valores do chat vinham do texto livre do modelo | Nada obrigava pergunta numérica a passar por função tipada | Caminho determinístico: o servidor lê valor/produto/taxa/prazo, calcula pelo núcleo **antes** do modelo, envia evento `calc` e o chat desenha a tabela direto do retorno (`components/chat/CalcCard.tsx`). Se a conferência achar número sem origem, o texto da IA é trocado pela explicação determinística (`lib/agent/explain-rf.ts`) | `rf-core.test.ts`; teste de navegador local (abaixo) | ✅ | — |
| P0-4 | /agente | Aceitação: 5 paráfrases, inclusive "10k" e "10.000,00" | — | `intent-rf.ts` | `rf-core.test.ts` ("cinco paráfrases"): todas → 13.251,03 / 487,65 / 12.763,38 | 🟡 | O caminho determinístico está testado. A resposta com o modelo real não pôde ser exercida daqui (api.groq.com bloqueado no sandbox); rodar `node scripts/finagent-eval.mjs <url>` numa prévia com chave |
| P0-5 | /agente | Sem chave, limite, timeout, stream interrompido, resposta vazia | A rota devolvia 503 sem chave; resposta vazia ficava sem aviso; stream cortado não oferecia nova tentativa | `app/api/chat/route.ts` (sem chave: responde o cálculo determinístico quando houver), `lib/agent/run.ts` (falha do modelo após o cálculo → explicação determinística), `components/Chat.tsx` (vazia/interrompida: mantém a pergunta, marca "interrompida" e oferece "Tentar de novo" sem duplicar) | Local: com o provedor de IA inacessível, `/api/chat` respondeu com cálculo + texto determinístico + conferência 19/19 | ✅ | Teste de conversa cancelada/retomada em WebKit ⏳ |
| P0-6 | / e /agente | Promessa de infalibilidade ("Nunca inventa cotações", "Cada número é conferido com a fonte") | Texto de marketing | `app/page.tsx`, `app/agente/page.tsx` | revisão manual | ✅ | — |
| P0-7 | /agente | Encaminhamento para "consultor da Monixing" sem canal publicado | Prompt mandava convidar a um consultor; `content/site.ts` não tem canal | `lib/agent/system-prompt.ts`: sem canal, orienta procurar profissional habilitado | revisão do prompt | ✅ | — |
| P0-8 | /agente ↔ /ferramentas | "Abrir esta conta na calculadora" e caminho inverso | Não existia | `CalcCard.tsx` → `sessionStorage` da aba (sem valores na URL) → `components/tools/InvestTools.tsx` lê e mostra "Conta aberta a partir do FinAgent (cenário …, CDI de …, referência …)"; botão "Perguntar ao FinAgent sobre este CDB" preenche a pergunta no chat | Playwright local: chat → calculadora mostrou R$ 2.763,38 de ganho líquido (= R$ 12.763,38 de saldo) com o mesmo CDI e referência; volta ao chat com a pergunta preenchida | ✅ | — |
| P0-9 | /ferramentas | Calculadora rotulava o **ganho** como "CDB líquido" e o chat chamava de líquido o **saldo** | Rótulo ambíguo | `InvestTools.tsx`: "ganho líquido" + "saldo líquido" separados | visual | ✅ | — |
| P0-10 | motor | Diferenciar 110% do CDI, CDI + 1,10 p.p. e prefixado 11% | Spread era somado à taxa anual | `rf-core.ts`: fator do spread = (1 + d)^DU × (1 + s)^(DU/252) | `rf-core.test.ts` | ✅ | Comparador (`lib/finance.compareFixedIncome`) passou a compor o spread também; ainda calcula por taxa anual (equivalente à convenção simplificada) e arredonda o bruto em centavos antes do IR: migrar para o núcleo ⏳ |

### Valores de aceitação (cenário congelado)

R$ 10.000; CDI efetivo 13,65% a.a.; 110% do CDI; 504 DU; 730 corridos; sem custos; IOF zero; IR 15%.
Referência independente (no teste, sem usar o código testado): d = 1,1365^(1/252) − 1; bruto = 10.000 × (1 + 1,1·d)^504.

| Campo | Esperado | Núcleo | Calculadora | Chat (ferramenta) |
|---|---|---|---|---|
| Bruto | R$ 13.251,03 | 13.251,0308 | 13.251,0308 | 13.251,03 |
| IR | R$ 487,65 | 487,6546 | 487,6546 | 487,65 |
| Líquido | R$ 12.763,38 | 12.763,3762 | 12.763,3762 | 12.763,38 |

Sem truncamento intermediário; arredondamento só na exibição (centavos).

## Casos de referência (seção 9)

Todos em `tests/referencias.test.ts`, com o esperado calculado de forma independente no próprio teste.

| Caso | Referência | Resultado | Estado |
|---|---|---|---|
| R$ 10 mil, 12% a.a., 5 anos | R$ 17.623,42 | 17.623,42 | ✅ |
| LCI 90% isenta × CDB IR 17,5%, 252 DU/365 dias | empate ≈ 107,83264% do CDI; R$ 1.220,54 | 107,83264%; 1.220,54 | ✅ |
| À vista 5% × 10 parcelas, modelo mensal | VP R$ 954,66; à vista vence por R$ 4,66 | 954,66; −4,66 | ✅ |
| Mesma compra com datas (21/12/2026; 1ª em 21/01/2027) | DU 21, 41, 61, 82, 103, 123, 145, 168, 188, 209; VP R$ 955,06 | iguais; 955,06 | ✅ |
| R$ 300 mil, 11,5% a.a., 360 meses | SAC R$ 3.567,07; Price R$ 2.842,24 | iguais; saldo final 0 | ✅ |
| DCF FCFF 1.200 mi, 8% × 5, g 4%, WACC 14% | R$ 14,55/ação | 14,55; r ≤ g recusado | ✅ |
| −10%, +10%, 10 meses zero | acumulado −1%; drawdown −10% | iguais | ✅ |
| R$ 5 mil/mês em perpetuidade a 6,5% reais | R$ 950.264,26 | 950.264,26 | ✅ |
| Zero cupom R$ 10 mil, 6 anos, 13,5% → 14,5% | −R$ 512,71 | −512,71 | ✅ |
| Renda 5.200, gastos 3.830, parcelas 520 | sobra 850 (1.370 se parcelas já nos gastos) | 850 / 1.370 | ✅ (a detecção de duplicidade parcela × gasto ainda não existe ⏳) |

## P0/P1/P2 restantes (não iniciados nesta rodada)

| Seção | Item | Estado | Observação |
|---|---|---|---|
| 3 | Regras fiscais versionadas por data | 🟡 | `lib/tax-rules.ts`: cada regra com vigência, data que decide (emissão, resgate ou venda), norma e situação da conferência; exibidas em /metodologia#impostos; teste confere que a alíquota de LCI por data é a mesma do cálculo. Nenhuma fonte consultada indica mudança no IR de ações pela Lei 15.588. Texto oficial dos arts. 36–40 não lido ⏳ |
| 3 | Compensação de prejuízos (ações, FIIs, day trade) | 🟡 | `lib/rv-tax.ts` + /ferramentas#ir-bolsa: três grupos separados, isenção de R$ 20 mil em ações, prejuízo levado adiante, DARF mínimo e vencimento em dia útil. 8 testes com contas à mão (`tests/rv-tax.test.ts`). Regras conferidas em fontes secundárias; íntegra da IN da Receita não lida (hosts bloqueados). IR retido na fonte pela corretora não entra |
| 3 | IR/IOF por lote em resgates parciais | ✅ (motor) | `lib/rf-lots.ts`: cada aporte é um lote com custo e prazo próprios; resgate parcial leva custo proporcional (soma dos IRs parciais = IR do resgate total; custo conservado; principal nunca tributado); ordem FIFO ou proporcional; resgate em valor líquido por bisseção com aviso de saldo insuficiente. Testes em `tests/rf-lots.test.ts`. Ligado à tela: calculadora "Resgate parcial com vários aportes" em /ferramentas#resgate (até 8 aportes, CDB/LCI até 2026/LCI 2027+, líquido ou bruto, FIFO ou proporcional, tabela lote a lote e comparação de imposto com a outra ordem). Teste novo com conta independente: R$ 8.000 líquidos, FIFO → bruto R$ 8.291,08, IR R$ 291,08 (17,5%). Achado: FIFO **não** paga necessariamente menos IR (lote antigo tem alíquota menor, mas mais rendimento por real); a tela compara em vez de afirmar regra. Compensação de prejuízos: ver linha própria ✅ |
| 3 | Empate numérico com fluxos diferentes | ✅ (motor) | `solveBreakEven`/`breakEvenCdiPct`: bisseção na mesma data focal, com datas reais, IOF e custo anual; devolve "unica" (com resíduo e iterações), "nenhuma" (sem troca de sinal no intervalo) ou "qualquer". Confere com a fórmula fechada até 1e−8. Ligado à tela no modo Avançado da calculadora de resgate (CDB × LCI isenta com custo anual; ex.: 22/04/2025→22/12/2026, LCI 90% → CDB 107,06% do CDI) ✅ |
| 3 | Precisão decimal (decimal.js) | ⏳ | hoje float64 com arredondamento só na exibição; diferenças < 1e−6 nos casos testados |
| 4 | Catálogo `docs/fontes.md` por campo | 🟡 | Criado com fonte, código, definição, unidade, frequência, revisão, licença, alternativa, consumidores e comportamento sem dado. Licenças de redistribuição comercial marcadas ⚠️ (a confirmar por análise qualificada). URLs não reabertas nesta rodada: BCB acessível, demais hosts bloqueados no sandbox |
| 4 | VALE3 −0,15% (barra) × −0,14% (mapa) | 🟡 | Causa estrutural confirmada no código: barra (`lib/live-snapshot.ts`, cache 5 s) e mapa (`components/MarketMap.tsx` via `withLiveQuotes`, cache 15 s e outro lote de símbolos) faziam consultas separadas ao Yahoo, em instantes diferentes. Correção: o mapa reutiliza a observação da barra (preço, variação e horário) para os papéis em comum. Não confirmado com valores brutos do pregão (Yahoo bloqueado no sandbox); depois que a barra se atualiza no navegador, o mapa mantém o horário da sua leitura, que fica exibido |
| 4 | Contradição /auditoria × home sobre feriados | ✅ | O widget "Bolsas pelo mundo" (`components/pulse/MarketPulse.tsx`) dizia "não considera feriados", mas `lib/market-hours.ts` aplica feriados por regra (o /auditoria estava certo). Rótulo corrigido com a limitação real (Tóquio/Hong Kong só fim de ano; sem sessões extraordinárias). Testes: `tests/market-hours.test.ts` (semana do Natal, Quarta de Cinzas 10/02/2027, horário de verão dos EUA, calendário bancário × negociação em 24/12 e 31/12) |
| 4 | Relógios: leilão, after-market e sessões especiais | ⏳ | só pré-abertura, contínuo, intervalo e leilão de fechamento modelados |
| 5.9 | Gestão de risco: "perde no máximo" | ✅ | `components/tools/MarketTools.tsx` agora diz "perda estimada se a ordem for executada no stop" e mostra o cenário de abertura com salto de 5% além do stop (`gapLoss` em `lib/tools.ts`). Testes: stop igual à entrada, alvo invertido, limite do capital sem alavancagem, venda a descoberto |
| 5.3 | Renda passiva: juro real ≤ 0 | ✅ | Mostrava "R$ ∞". Agora diz que a perpetuidade não tem solução finita e sugere prazo definido. Teste: juro 0 e −1% → infinito; 10 anos a 0% → R$ 600.000 |
| 5.4 | Monte Carlo: volatilidade zero × juros compostos; semente reproduzível | ✅ | Teste com laço independente (R$ 10 mil + R$ 500/mês, 8% a.a., 10 anos): P5 = P50 = P90 = referência; mesma semente → mesmo P50 |
| 5.12 | Raio-X: "exemplo fictício", cauda com poucos meses, volatilidade nula | 🟡 | O rótulo "exemplo fictício" some quando a pessoa troca a série; modo avançado explica desvio amostral, retorno mínimo do Sortino (CDI do mês) e definição de VaR/CVaR, e avisa quando a cauda de 5% tem 1–2 observações (< 60 meses); volatilidade nula mostra "—" em vez de Sharpe/Sortino. Já existia: CDI realizado (SGS 4391) alinhado por mês e acumulação geométrica. Falta: lacunas na série colada |
| 5 | Demais ferramentas (itens 1, 2, 5–8, 10, 11) e o restante de 3, 4 | ⏳ | |
| 6 | Cinco estudos reproduzíveis | ⏳ | |
| 7 | Novos módulos (comparador, análise gráfica, simulador histórico…) | ⏳ | |
| 8 | /auditoria com contagem gerada pela última execução | ✅ | `scripts/test-report.mjs` → `content/test-report.json` |
| 8 | Acessibilidade 200%, WebKit, 360/768/1440 px | ⏳ | |

## Animações 3D por seção

Cada cena ilustra o propósito da página (fontes em `media-src/blender/`):

| Página | Cena | Por quê | Status |
|---|---|---|---|
| /carteira | carteira em fatias (recriação em 1600×900 da animação enviada pelo dono, 23/12; moeda de R$ no centro desde 28/12) | carteira dividida em classes, com etiquetas e sem percentuais (ilustrativa) | ✅ |
| /carteira (clique na moeda) | moedas enchem o círculo e transbordam (28/12) | juntar patrimônio na carteira; some com "reduzir movimento" | ✅ |
| /agente | robô assistente (substituiu o ábaco, que não foi entendido) | dúvida de dinheiro chega, a IA lê e devolve resolvida e organizada | ✅ |
| /investimentos | O encaixe certo: opções de formatos diferentes testadas em "Seu objetivo" (25/12) | encontrar o investimento que serve ao objetivo; opções sem nome de produto, para não tratar nenhuma classe como errada | ✅ |
| /noticias | Notícias que mexem com o mundo: cartões por assunto orbitam o globo e mandam sinais (25/12) | o que está mexendo com o mercado; só assuntos, nenhuma manchete inventada | ✅ |
| /indicadores | Do zero ao avançado: escada que sai de um livro até o capelo (25/12) | aprender finanças por etapas | ✅ |
| /ferramentas | A conta na sua frente: calculadora resolve 1000 × 1,1 = R$ 1.100 (25/12) | ferramentas de cálculo; a conta exibida é verdadeira | ✅ |
| /gestao | Bolso furado vazando moedas; ao clicar, a engrenagem da Monixing tapa o furo e o bolso enche (31/12) | conserte o seu bolso: quem estanca o vazamento é a pessoa | ✅ |
| /newsletter | A edição de todo dia: a folha sai do envelope e o relógio dá a volta (25/12) | edição diária entregue ao leitor | ✅ |
| /oportunidades | O que está no radar: a varredura faz surgir cada classe (25/12) | ativos acompanhados; alturas decorativas, sem sentido de retorno | ✅ |
| início | candle nascendo do preço, com as quatro etiquetas (28/12) | explica abertura, mínima, máxima e fechamento; variação total zero no ciclo, para não sugerir tendência | ✅ |
| início | colunas em três camadas (28/12) | separa o aplicado, os juros e os juros sobre juros; alturas exatas a 28% por período | ✅ |
| início | moedas trocando de símbolo em portais (28/12) | capital muda de moeda ao cruzar fronteiras; nenhuma cotação | ✅ |

Testado (Playwright, build local): vídeo carrega em 1280 e 390 px, sem rolagem lateral, sem erros de página;
com "reduzir movimento" fica só o pôster. Texto à esquerda e cena à direita a partir de 861 px;
abaixo disso a cena ganha faixa própria depois do texto (`.scene-head` em globals.css).

## Publicação de 22/12/2026 e verificação no ar

- Produção no commit `439c338`: 10 páginas abertas em 1280 e 390 px, sem erro de JavaScript; cenas 3D carregam.
- FinAgent real: "R$ 10.000 em CDB de 110% do CDI por 730 dias" → bruto R$ 13.251,03, IR R$ 487,65, líquido R$ 12.763,38 (33 números conferidos, 0 sem origem). ✅
- Defeito achado no ar: "O que é inflação implícita?" respondia e terminava em erro. A pergunta obrigava o uso de ferramenta e o Groq encerra o stream com erro quando o modelo não chama nenhuma. Corrigido (conceito sem número não obriga; se ainda ocorrer, tenta de novo sem mostrar o rascunho). `tests/agent-groq.test.ts` falha no código antigo e passa no novo. ✅
- Defeito achado no ar: páginas estouravam a largura em 320/360 px e o botão do menu ficava cortado; em /investimentos, também em 390 px (volume financeiro). Corrigido e medido em 320, 360 e 390 px com dados reais. ✅

## O que não foi possível validar daqui

- Respostas do modelo de linguagem no sandbox (host bloqueado); amostras conferidas direto em produção em 22/12/2026.
- Fontes B3, Yahoo, Olinda/BCB, Tesouro Direto, Planalto: hosts bloqueados no sandbox; validar numa prévia.

## Reversão

Todas as mudanças desta rodada estão em commits separados no branch `claude/zen-knuth-viviyw`. Para desfazer:

```bash
git revert <commit>
```

O núcleo novo (`lib/rf-core.ts`) é aditivo; a calculadora voltou a depender dele. Para isolar, revertam-se juntos `lib/tools.ts` e `lib/rf-core.ts`.

## Newsletter: contas fora da IA (31/12/2026)

| Item | Verificação | Situação |
|---|---|---|
| "Conceito do dia" | Escrito e calculado pelo site (`lib/daily-concept.ts`) com o núcleo financeiro; valores conferidos em `tests/newsletter.test.ts` | ✅ |
| Checagem do texto da IA | Frase com número, ativo ou cargo "ex-..." fora das fontes é apagada, em todas as seções (`lib/newsletter-check.ts`) | ✅ |
| Itens do "Resumo" e de "O que acompanhar" | Sem manchete citada, o item é apagado; citações sem parênteses duplicados | ✅ |
| Manchetes explicativas, boato do Pix, nomes fora das fontes, opinião no fim da frase e alta trocada por queda | Filtrados antes ou depois da IA, com testes | ✅ |
| Sentido das notícias resumidas pela IA | Os filtros reduzem o risco, mas não garantem a interpretação; cada fato tem link para a fonte | ⚠️ |
