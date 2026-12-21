# Auditoria financeira — Monixing (16/12/2026, America/Sao_Paulo)

Versão pública e atualizada (ciclos de 16, 17 e 18/12/2026): página `/auditoria` do site (`app/auditoria/page.tsx`).

Legenda: ✅ VALIDADO · ✅ CORRIGIDO E TESTADO · ⚠️ PARCIALMENTE VALIDADO · ❌ PENDENTE · 🔒 DEPENDE DE ACESSO OU CREDENCIAL

## Erros encontrados e corrigidos

| # | Erro | Causa | Correção | Antes → depois | Status |
|---|------|-------|----------|----------------|--------|
| 1 | Equivalência CDB × LCI superestimada | Fórmula linear `LCI ÷ (1 − IR)` em `lib/tools.ts`, `FixedIncomeExplorer` e no prompt do FinAgent | `cdiEquivalence` em `lib/finance.ts`: iguala rendimentos líquidos após capitalização diária, com IOF | LCI 90%, CDI 13,65%, 1 ano: 109,1% → **107,83%**; reinserida, a diferença de líquido é 0 | ✅ CORRIGIDO E TESTADO |
| 2 | Simulador de oferta usava `CDI × %` | Aproximação `(base × rate)/100` | `cdiPctAnnual` (taxa diária) | 110% de 13,65%: 15,015% → **15,11%** | ✅ CORRIGIDO E TESTADO |
| 3 | FinAgent explicava 15,11% como 13,65% × 1,10 | Modelo explicava sem a conta executada | Ferramenta devolve `como_calculamos` com a fórmula real; regra no prompt | Explicação reproduz a capitalização diária | ⚠️ PARCIALMENTE VALIDADO (sem chamada ao modelo neste ambiente) |
| 4 | Comparador do FinAgent ignorava IOF | `compareFixedIncome` de `finance.ts` sem IOF | `netYield`: bruto → IOF → IR sobre (bruto − IOF) | Resgates < 30 dias agora pagam IOF | ✅ CORRIGIDO E TESTADO |
| 5 | Tabelas de IR/IOF duplicadas | `irRate` em dois arquivos | Fonte única em `lib/finance.ts` | — | ✅ CORRIGIDO E TESTADO |
| 6 | Relógio dizia que a B3 fecha às 17h em dezembro | Horário fixo o ano todo | `lib/market-hours.ts`: B3 até 18h (leilão 17h55–18h) com EUA no horário padrão, 17h no horário de verão americano; feriados por regra; Quarta de Cinzas às 13h; intervalos de Tóquio e Hong Kong; fechamentos antecipados NYSE/LSE | 16/12/2026 15h10: "fecha em 2h49" | ✅ CORRIGIDO E TESTADO |
| 7 | PETR4/VALE3/ITUB4 com variação diferente na barra e no mapa | Barra: Yahoo (15 min de atraso); mapa e lista: brapi `/quote/list` com cache de 3 h | `withLiveQuotes` (mapa) e `/api/mercado/cotacoes` (linhas visíveis da lista) usam a mesma fonte da barra, com horário do último negócio | Mesmo ativo, mesma fonte e metodologia | ⚠️ PARCIALMENTE VALIDADO (Yahoo não responde do ambiente de teste; validar em produção) |
| 8 | Raio-X: "CDI 29,2% em 24 meses" | CDI atual aplicado como constante | CDI realizado mês a mês (BCB SGS 4391) no período informado; constante só como simulação rotulada | 12/2024–11/2026: CDI realizado 30,1% | ✅ CORRIGIDO E TESTADO |
| 9 | Sharpe/Sortino usavam CDI médio constante | Excesso calculado com rf fixo | Excesso mês a mês sobre o CDI do mês | — | ✅ CORRIGIDO E TESTADO |
| 10 | Notícia política classificada como "Bolsa e empresas" | Regex aceitava "ações" e "resultado" soltos | Só termos de mercado; manchete política sem ativo vai para Economia ou sai | Testes com manchetes reais de exemplo | ✅ CORRIGIDO E TESTADO |
| 11 | Dados legais "a informar" fixos no código | Sem configuração | Variáveis `NEXT_PUBLIC_LEGAL_*` na Vercel | Proprietário preenche sem mexer no código | ✅ CORRIGIDO (🔒 dados dependem do proprietário) |
| 12 | Sem página de metodologia | — | `/metodologia` + "Como calculamos?" em cada ferramenta + link no rodapé | — | ✅ CORRIGIDO |

## Validado sem alteração (cálculo conferido por teste independente)
Juros compostos, CDB 100%/110% do CDI, juro real, renda passiva, Graham, Bazin, Gordon (bloqueia k ≤ g), SAC e Price (saldo final zero), à vista × parcelado (R$ 954,66 / R$ 4,66), retorno acumulado, marcação a mercado (−R$ 512,71), DCF (R$ 14,55; bloqueia g ≥ r), gestão (saldo R$ 850), inflação implícita (6,16%). Ver `TESTES_FINANCEIROS.md`.

## Arquivos alterados
`lib/finance.ts`, `lib/tools.ts`, `lib/market.ts`, `lib/market-hours.ts` (novo), `lib/news.ts`, `lib/agent/{run,system-prompt,tools}.ts`, `components/{FixedIncomeExplorer,MarketMap,MarketHeatmap,VariableIncomeExplorer,Footer}.tsx`, `components/pulse/MarketSessions.tsx`, `components/tools/{InvestTools,MarketTools,kit}.tsx`, `content/site.ts`, `app/metodologia/page.tsx` (novo), `app/api/indices/cdi-mensal/route.ts` (novo), `app/api/mercado/cotacoes/route.ts` (novo), `app/sitemap.ts`, `app/globals.css`, `tests/finance.test.ts` (novo), `package.json`.
