# Testes financeiros

Rodar: `npm test` (Node test runner + tsx). Arquivos: `tests/*.test.ts`. Resultado em 17/12/2026: **36 testes, 36 aprovados, 0 reprovados**.

| Teste | Esperado | Obtido |
|---|---|---|
| 01 Juros compostos | R$ 17.623,42 | 17.623,4168 |
| 02 CDB 100% CDI | bruto 1.365,00; líquido 1.126,125 | 1.365,00; 1.126,125 |
| 03 CDB 110% CDI, 504 du | 13.251,03 / 12.763,38 | 13.251,03 / 12.763,38 |
| 04 Equivalência LCI 90% | ≈107,83% | 107,8326%; reinserida, líquidos iguais (1e-6) |
| 05 Juro real | ≈8,52% | 8,519% |
| 06 Renda passiva | ≈950.264,26 | 950.264,26 |
| 07 Graham | 50,82 | 50,823 |
| 08 Bazin | 40,00 | 40,00 |
| 09 SAC / Price | 3.567,07 / 2.842,24 | 3.567,07 / 2.842,24 |
| 10 À vista × parcelado | VP 954,66; vantagem 4,66 | 954,664 / 4,664 |
| 11 Acumulado | −1% | −1% |
| 12 Marcação a mercado | −512,71 | −512,708 |
| 13 DCF | 14,55 | 14,550 |
| 14 Gestão | 850 | 850 |
| 15 Inflação implícita | ≈6,16% | 6,158% |

Adicionais aprovados: IR nas fronteiras, IOF (1/15/29/30/31 dias, NaN), ordem IOF→IR, prejuízo sem IR, 110% do CDI = 15,11%, taxa zero, taxa negativa, inflação negativa, NaN/infinito, aportes no início, valores extremos, equivalência com IOF e com IR de 5%, relógio das bolsas (B3 dez/jul, feriados, Thanksgiving, intervalos, Cinzas), Raio-X com CDI histórico, classificação de notícias.

Não cobertos ainda: datas reais com calendário de feriados no à vista × parcelado, resgates parciais, mudanças tributárias por data de emissão em fluxos longos, falhas de API simuladas (mock de rede).

## Ciclo de 17/12/2026 (11 testes novos)
- `calendar.test.ts`: feriados nacionais 2026 por regra (Carnaval 16–17/02, Sexta-feira Santa 03/04, Corpus Christi 04/06, Consciência Negra nacional só a partir de 2024, 24/12 não é feriado bancário); dias úteis início inclusivo/fim exclusivo; 31/01 + 1 mês = 28/02 ou 29/02; fator líquido com IOF do 25º dia (16%) e IR 22,5%; à vista × parcelado com datas (vencimento em domingo vai para segunda, saldo final, CDI de equilíbrio devolve VP = preço à vista, entrada e cashback).
- `coupon.test.ts`: cupons semestrais NTN-F 4,88088% e NTN-B 2,95630%; datas a partir do vencimento; Renda+ 240 e Educa+ 60 parcelas terminando no vencimento (Educa+ 2027 da vitrine: 15/01/2027 a 15/12/2031); soma dos custos dos lotes = valor aplicado; IR do 1º cupom.
- `montecarlo.test.ts`: Cholesky reconstrói a correlação e rejeita matriz inválida; sem volatilidade reproduz a conta determinística rebalanceada; 10.000 trajetórias com erro padrão < 0,6 p.p. e metade das trajetórias a menos de 2 p.p.
- `profile.test.ts`: 5.000 respostas aleatórias — pontuações em 0..100, classes e subclasses somam 100%, sem pesos negativos, sem cripto/exterior quando recusados, teto de renda variável respeitado. **Achou e corrigiu** um arredondamento que mostrava 25,1% de renda variável num teto de 25%.
