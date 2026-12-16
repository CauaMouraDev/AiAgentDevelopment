# Testes financeiros

Rodar: `npm test` (Node test runner + tsx). Arquivo: `tests/finance.test.ts`. Resultado neste ciclo: **25 testes, 25 aprovados, 0 reprovados**.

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
