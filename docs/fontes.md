# Catálogo de fontes por campo

Complementa `docs/FONTES_DE_DADOS.md` (estado da conferência de cada série) e a tabela pública de `/metodologia#fontes`.
Aqui cada **campo exibido** aponta para a fonte oficial, a definição, a unidade e o que o site faz quando o dado falta.

**Licença e redistribuição:** nenhuma linha abaixo afirma permissão de redistribuição comercial. Dados públicos visíveis
não são automaticamente redistribuíveis. A coluna "Licença" registra o que precisa ser confirmado por análise qualificada
antes de uso comercial. ⚠️ = pendente de confirmação.

Fuso de exibição: America/Sao_Paulo (Brasília). Datas sempre completas (dd/mm/aaaa) e com a data de referência da fonte.

| Campo exibido | Fonte oficial e código | Definição e unidade | Frequência / defasagem | Revisão | Licença | Alternativa | Consumidores | Sem dado |
|---|---|---|---|---|---|---|---|---|
| Selic meta | BCB SGS 432 — https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados | Meta definida pelo Copom, % a.a. | por reunião; publicação no dia | não revisa | dados abertos BCB ⚠️ | — | barra, /indicadores, FinAgent | mostra "indisponível"; FALLBACK_RATES só como premissa rotulada |
| CDI (taxa anual) | BCB SGS 4389 | DI over anualizado, base 252, % a.a. | diária; D+1 útil | não revisa | dados abertos BCB ⚠️ | SGS 12 (diária, % a.d.) | calculadoras, FinAgent (`simular_renda_fixa`), barra | FinAgent recusa simular pós-fixado sem CDI e explica; calculadoras usam o valor do campo, editável |
| CDI no mês | BCB SGS 4391 | DI acumulado no mês, % a.m. | mensal; mês corrente parcial descartado | não revisa | dados abertos BCB ⚠️ | — | Raio-X | compara com CDI constante e diz que é simulação |
| IPCA 12 meses | BCB SGS 13522 (IBGE) | variação acumulada em 12 meses, % | mensal; ~10 dias após o mês | raramente | dados abertos BCB/IBGE ⚠️ | IBGE/SIDRA tabela 1737 | taxa real, FinAgent | campos reais viram "—" |
| IPCA mensal | BCB SGS 433 (IBGE) | variação mensal, % a.m. | mensal | raramente | ⚠️ | SIDRA 1737 | máquina da inflação, Raio-X | "—" |
| Poupança | BCB SGS 195 | rendimento por data de aniversário, % a.m. | diária (por aniversário) | não revisa | ⚠️ | regra legal (0,5% a.m. + TR com Selic > 8,5%) | FinAgent, renda fixa | FinAgent recusa comparar com taxa inventada |
| TR | BCB SGS 7811 | % a.m. | mensal | não revisa | ⚠️ | SGS 226 (diária por período) | poupança | "—" |
| Dólar comercial | BCB SGS 1 / PTAX Olinda | R$ por US$, venda | diária / boletins | PTAX tem boletins intermediários | ⚠️ | — | barra | mostra a data do boletim; nunca rotula PTAX de outro dia como de hoje |
| Ações, FIIs, Ibovespa | Yahoo Finance (spark) | último preço e variação do dia, R$ / pontos | 15 s de cache; atraso de 15 min da B3 | — | ⚠️ termos do provedor não concedem licença explícita de redistribuição | brapi (lista) | barra, mapa, fichas, carteira | item some da barra; mapa diz "indisponível" |
| IFIX | B3 InstrumentQuotation/IFIX | pontos | 15 s; atraso 15 min | — | ⚠️ | Yahoo IFIX.SA (troca identificada na fonte exibida) | barra, /indicadores | "—" |
| DI futuro (DI1) | B3 DerivativeQuotation/DI1 | taxa % a.a. por contrato, base 252 | 15 s; atraso 15 min | ajuste diário | ⚠️ | — | curva de juros | sem negócio no dia: usa ajuste anterior, marcado |
| Tesouro Direto | Tesouro Direto (vitrine) + Tesouro Transparente | taxa % a.a. e PU, R$ | intradiária / diária | — | dados abertos Tesouro Transparente ⚠️ | — | /investimentos, cupons | "indisponível" |
| Debêntures | ANBIMA `dbAAMMDD.txt` | taxa indicativa, % | diária | — | ⚠️ uso de dados ANBIMA requer confirmar termos | — | renda fixa | lista some |
| Cripto | CoinGecko | preço em R$ e variação 24 h | 1 min | — | ⚠️ plano gratuito tem termos de atribuição | Binance (stream) | barra, /investimentos | item some |
| Boletim Focus | BCB Olinda ExpectativasMercadoAnuais | mediana das expectativas | semanal | revisa a cada boletim | ⚠️ | — | /indicadores | mostra a data do boletim |
| Notícias | InfoMoney, Bloomberg Línea, Google News (RSS) | manchete, veículo, horário, link | 10–30 min | — | ⚠️ só título e link, sem reproduzir texto | — | /noticias, newsletter, FinAgent | seção diz que não há notícias |
| IR renda fixa | Lei 11.033/2004, art. 1º | tabela regressiva por dias corridos | — | lei | público | — | `lib/finance.ts`, `lib/rf-core.ts` | — |
| IOF | Decreto 6.306/2007, art. 32 e anexo | % do rendimento por dia corrido (1–29) | — | decreto | público | — | `lib/finance.ts` | — |
| IR 5% LCI/LCA/CRI/CRA a partir de 2027 | Lei 15.588/2026 | alíquota fixa sobre o rendimento | — | lei | público | — | `lib/ir-isentos.ts` | 🔒 texto consolidado (arts. 36–40) ainda a conferir: planalto.gov.br bloqueado no ambiente de teste |
| Feriados (dias úteis bancários) | feriados nacionais por lei (Lei 662/1949 e alterações; Lei 14.759/2023 — 20/11) + Carnaval, Sexta-feira Santa e Corpus Christi, que não são feriados federais mas não têm expediente bancário | dias sem expediente bancário nacional | anual, por regra | — | público | calendário ANBIMA | `lib/calendar.ts` | — |
| Feriados (negociação B3) | regra + calendário B3 (24/12 e 31/12 sem pregão) | dias sem pregão | anual | B3 pode decretar sessões especiais | público | — | `lib/market-hours.ts` | sessões extraordinárias não previstas (limitação exibida) |

## Índices próprios (não são cotações)

| Campo | Definição | Onde está documentado |
|---|---|---|
| Índice FYP (0–100) | pontuação própria de saúde financeira | `/gestao`, `lib/pocket.ts` (pesos por componente) ⏳ publicar pesos e exemplo |
| Termômetro de sentimento | índice próprio de medo/ganância | `lib/sentiment.ts` ⏳ publicar pesos e cobertura dos componentes faltantes |
