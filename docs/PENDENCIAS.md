# Pendências e progresso

Arquivo de continuidade da auditoria pedida em 16/12/2026. Atualize a cada etapa.

## Concluído neste ciclo
Ver `AUDITORIA_FINANCEIRA.md` (itens 1–12).

## 🔒 Depende de acesso ou credencial
- Texto oficial da Lei 15.588/2026 (planalto.gov.br bloqueado no ambiente): confirmar arts. 36–38 e 40 (LIG, "emitidos e integralizados", mercado secundário, vigência).
- Yahoo Finance, Fundamentus, Olinda (PTAX), vitrine do Tesouro e ANBIMA bloqueados no ambiente de teste: validar cotações e relógio em produção após o deploy.
- Publicação em produção: aguarda autorização do proprietário (deploys da Vercel também estavam com limite de 24 h).
- Dados legais (razão social, CNPJ, sede, e-mail, encarregado LGPD, foro, registro CVM): o proprietário preenche nas variáveis `NEXT_PUBLIC_LEGAL_*` da Vercel.

## ⚖️ Requer avaliação jurídica profissional
- Uso de "Consultoria financeira" no slogan, na página inicial e na descrição do site: consultoria de valores mobiliários exige registro na CVM (Resolução CVM 19/2021). O site já declara caráter educacional; avaliar a redação.
- Política de reembolso e termos sem os dados do fornecedor (Decreto 7.962/2013, CDC).

## ❌ Pendente (próximos ciclos)
- À vista × parcelado: modo com datas reais (feriados, dias úteis, IOF/IR por resgate, entrada, cashback, tabela mês a mês das estratégias A e B, CDI de equilíbrio).
- Tesouro com juros semestrais: cupons datados, IR por cupom e reinvestimento; RendA+ e Educa+ com fluxo próprio; gráficos limitados ao vencimento.
- Monte Carlo: modo com 10.000 trajetórias, várias classes com correlação, teste de convergência.
- Curva de juros: diferenciar Tesouro × DI futuro × zero-cupom; interpolação de vértices.
- Calendário financeiro com feriados para dias úteis reais (ANBIMA).
- Séries não usadas hoje (IPCA-15, INPC, IGP-M, TR, PIB, desemprego, IFIX, Focus): incluir com código, unidade e data de referência.
- Revisão integral de cursos (8), aulas (42) e indicadores (68) — conteúdo extenso, revisar por lote.
- Newsletter: validar números com o mesmo instantâneo de dados e testar envio só em ambiente de teste.
- Perfil de investidor e carteiras-modelo: auditar pontuação e somas de 100%.
- FinAgent: validação automática entre o resultado das ferramentas e os números da resposta final.
- Termômetro da bolsa (widget da home) segue com a variação da lista da brapi (300 ações): rotulado com a hora da leitura; avaliar fonte intradiária.
- Auditoria de segurança (RLS do Supabase, rotas privadas) e de desempenho (Core Web Vitals, Safari/iPhone).
