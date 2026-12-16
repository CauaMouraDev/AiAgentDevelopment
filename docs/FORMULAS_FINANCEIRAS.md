# Fórmulas financeiras (implementação única em `lib/finance.ts` e `lib/tools.ts`)

| Conceito | Fórmula | Função |
|---|---|---|
| Mensal equivalente | (1 + i_a)^(1/12) − 1 | `annualToMonthly`, `toMonthly` |
| Diária útil | (1 + i_a)^(1/252) − 1 | `dailyRate` |
| Anual equivalente | (1 + i_m)^12 − 1 | `monthlyToAnnual`, `toAnnual` |
| Real (Fisher) | (1 + nominal)/(1 + inflação) − 1 | `realRate` |
| IPCA+ nominal | (1 + IPCA)(1 + real) − 1 | `ipcaPlusNominal` |
| VF com aportes | VP(1+i)^n + PMT((1+i)^n − 1)/i (×(1+i) se no início) | `futureValue` |
| VP | VF/(1+i)^n | `presentValue` |
| Acumulado | Π(1 + r) − 1 | `accumulated` |
| CAGR | (VF/VP)^(1/anos) − 1 | `cagr` |
| % do CDI | (1 + d·%)^du − 1, d = (1+CDI)^(1/252) − 1 | `cdiGross`, `cdiPctAnnual` |
| Inverso | ((1 + bruto)^(1/du) − 1)/d | `cdiPctForGross`, `cdiPctFor` |
| Líquido | bruto − IOF(bruto) − IR(bruto − IOF) | `netYield` |
| Equivalência CDB×LCI | %CDB = cdiPctForGross(líquido_LCI/((1−IR)(1−IOF))) | `cdiEquivalence` |
| Price | PV·i/(1 − (1+i)^−n) | `amortize`, `pricePmt` |
| Graham | √(22,5·LPA·VPA), LPA e VPA > 0 | `graham` |
| Bazin | D/yield | `bazin` |
| Gordon | D0(1+g)/(k − g), k > g | `gordon` |
| DCF | Σ FCF_t/(1+r)^t + FCF_n(1+g)/(r−g)/(1+r)^n − dívida líquida | `dcf2` |
| Inflação implícita | (1+pré)/(1+real) − 1 | `breakeven` |

## Antes × depois
- Equivalência: `LCI/(1−IR)` → solução exata pelos líquidos (109,1% → 107,83%).
- Oferta em % do CDI: `CDI × %` → capitalização diária (15,015% → 15,11%).
- Raio-X: CDI constante → CDI realizado mês a mês.
