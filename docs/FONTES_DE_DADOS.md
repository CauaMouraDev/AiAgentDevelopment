# Fontes de dados

A tabela pública fica em `/metodologia#fontes` (mesmo conteúdo, mantido em `app/metodologia/page.tsx`).

| Série | Código / endpoint | Unidade | Periodicidade | Verificação neste ciclo |
|---|---|---|---|---|
| Selic meta | BCB SGS 432 | % a.a. | por reunião do Copom | ✅ consultada: 13,75% (a série traz data até a próxima reunião, 27/01/2027; o site nunca exibe data futura) |
| CDI anualizado | BCB SGS 4389 | % a.a., base 252 | diária | ✅ consultada |
| CDI diário | BCB SGS 12 | % a.d. | diária | ✅ consultada (0,050788% em 15/12/2026) — referência; o site usa 4389 |
| CDI no mês | BCB SGS 4391 | % a.m. | mensal | ✅ consultada (dez/2026 parcial 0,56% descartado) |
| IPCA 12 meses | BCB SGS 13522 | % | mensal | ✅ consultada |
| IPCA mensal | BCB SGS 433 | % a.m. | mensal | ✅ consultada |
| Poupança | BCB SGS 195 | % a.m. | diária | ⚠️ `ultimos/1` respondeu 304 sem conteúdo; o site usa a consulta por intervalo de datas |
| Dólar comercial (venda) | BCB SGS 1 | R$ | diária | ✅ consultada |
| PTAX | BCB Olinda | R$ | boletins | 🔒 olinda.bcb.gov.br bloqueado no ambiente de teste; funciona em produção |
| Ações/FIIs/Ibovespa ao vivo | Yahoo Finance spark/chart | R$, pontos | 15 s (atraso de 15 min da B3) | 🔒 bloqueado no ambiente de teste; validar em produção |
| Lista da B3 | brapi `/quote/list` | — | 3 h | ✅ consultada (750 ações, 700 fundos, 869 BDRs) |
| Fundamentos/proventos | Fundamentus | — | 6–12 h | 🔒 bloqueado no ambiente de teste; validado em produção anteriormente |
| Tesouro Direto | vitrine oficial + Tesouro Transparente | % a.a., R$ | intradiária / diária | ⚠️ Tesouro Transparente acessível; vitrine só em produção |
| Debêntures | ANBIMA `dbAAMMDD.txt` | % (taxa indicativa) | diária | ✅ em produção (1.196 papéis); 🔒 no ambiente de teste |
| Cripto | CoinGecko | R$ | 1 min | ✅ consultada |

| IPCA-15 | BCB SGS 7478 | % a.m. | mensal | ✅ consultada em 17/12/2026 (nov/2026 0,22%) |
| INPC | BCB SGS 188 | % a.m. | mensal | ✅ consultada (nov/2026 0,41%) |
| IGP-M | BCB SGS 189 | % a.m. | mensal | ✅ consultada (nov/2026 1,24%) |
| TR | BCB SGS 7811 | % a.m. | mensal | ✅ consultada (dez/2026 0,1705%). A série 226 é diária, por período |
| Desemprego | BCB SGS 24369 (IBGE, PNAD Contínua) | % | trimestre móvel | ✅ consultada (out/2026 5,1%) |
| PIB trimestral dessazonalizado | BCB SGS 22109 | índice | trimestral | ✅ consultada; usada para trimestre contra trimestre |
| PIB trimestral sem ajuste | BCB SGS 22099 | índice | trimestral | ✅ consultada; tem sazonalidade (queda no 4º tri), usada só para comparar com o mesmo trimestre do ano anterior |
| PIB mensal | BCB SGS 4380 | R$ milhões correntes | mensal | ✅ consultada; soma de 12 meses |
| Boletim Focus | BCB Olinda `ExpectativasMercadoAnuais` | mediana | semanal | ⚠️ funcionando em produção (boletim de 11/12/2026); só o indicador cheio (sem IndicadorDetalhe). Não houve como conferir os números fora do site (olinda bloqueado no ambiente de teste). A mediana de IPCA 2026 (5,20%) implica cerca de 0,7% em dezembro, já que jan–nov acumulou 4,47% (SGS 433): reconferir no boletim publicado. Selic 2026 sem mediana na última data |

| IFIX | B3 `cotacao.b3.com.br/mds/api/v1/InstrumentQuotation/IFIX` (reserva: Yahoo `IFIX.SA`) | pontos | 15 s (atraso B3 de 15 min) | ✅ conferida em produção em 21/12/2026 (3.503,91 pts às 11:38) |
| DI futuro (DI1) | B3 `cotacao.b3.com.br/mds/api/v1/DerivativeQuotation/DI1` | % a.a. por contrato | 15 s (atraso B3 de 15 min) | ✅ conferida em produção em 21/12/2026; sem negócio no dia, usa o ajuste anterior (marcado com *) |
