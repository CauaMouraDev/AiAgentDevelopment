# Regras tributárias usadas pelo motor

| Regra | Implementação | Base legal | Verificação |
|---|---|---|---|
| IR regressivo 22,5/20/17,5/15% por dias corridos (≤180, ≤360, ≤720, >720) | `irRate` | Lei 11.033/2004, art. 1º | ✅ testada nas fronteiras 179/180/181, 359/360/361, 719/720/721 |
| IOF regressivo nos primeiros 29 dias (96% → 3%) | `IOF_TABLE`, `iofRate` | Decreto 6.306/2007, art. 32, anexo | ✅ testada (1, 15, 29, 30, 31 dias) |
| Ordem: bruto → IOF → IR sobre (bruto − IOF) | `netYield` | — | ✅ testada |
| LCI/LCA/CRI/CRA isentos (PF) se emitidos até 31/12/2026; 5% a partir de 1º/01/2027 | `lib/ir-isentos.ts` | Lei 15.588/2026 | 🔒 texto oficial não consultado neste ciclo (planalto.gov.br bloqueado no ambiente) |
| Debêntures incentivadas e poupança isentas (PF) | catálogo | Lei 12.431/2011 (debêntures incentivadas) | ⚠️ regra conhecida, não reconsultada no texto oficial |

## Pendente de confirmação no texto oficial da Lei 15.588/2026
Pontos relatados na auditoria do proprietário, a confirmar nos arts. 36, 37, 38 e 40 antes de alterar o site:
data da lei (15/12/2026) e publicação (16/12/2026); inclusão da LIG; critério "emitidos **e integralizados** até 31/12/2026";
tratamento no mercado secundário; vigência dos 5%. O site hoje usa a data de emissão como critério e já cita a LIG no FinAgent.
