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

Não verificados neste ciclo (não usados pelo site hoje): IPCA-15, INPC, IGP-M, TR, PIB, desemprego, IFIX, curva de juros futuros (DI1), Boletim Focus. Ver `PENDENCIAS.md`.
