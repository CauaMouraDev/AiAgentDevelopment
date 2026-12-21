# Pendências e progresso

Arquivo de continuidade da auditoria pedida em 16/12/2026. Atualize a cada etapa.

## Concluído
Ver `AUDITORIA_FINANCEIRA.md` (itens 1–12). Em 17/12/2026:
- ✅ Publicado em produção (deploy do commit ea33894 concluído; páginas e APIs principais conferidas).
- ✅ Calendário financeiro com feriados nacionais por regra (`lib/calendar.ts`).
- ✅ À vista × parcelado com datas reais: dias úteis, IOF/IR por resgate, entrada, cashback, tabela parcela a parcela e CDI de equilíbrio.
- ✅ Tesouro com juros semestrais, Renda+ e Educa+: fluxo datado, IR por pagamento, reaplicação e comparação com o título sem cupom (nova ferramenta `#cupons`).
- ✅ Monte Carlo com até 10.000 trajetórias, 3 classes correlacionadas e teste de convergência.
- ✅ Perfil de investidor auditado por fuzzing (5.000 casos); arredondamento acima do teto de renda variável corrigido.
- ✅ Supabase: RLS conferido (cada usuário só lê e altera as próprias linhas; tabelas de servidor sem políticas = acesso negado ao navegador); execução pública de `handle_new_user` revogada (migração 006).

## 🔒 Depende de acesso ou credencial
- Texto oficial da Lei 15.588/2026 (planalto.gov.br bloqueado no ambiente): confirmar arts. 36–38 e 40 (LIG, "emitidos e integralizados", mercado secundário, vigência).
- Yahoo Finance, Fundamentus, Olinda (PTAX), vitrine do Tesouro e ANBIMA bloqueados no ambiente de teste: validar cotações e relógio em produção após o deploy.
- Publicação em produção: aguarda autorização do proprietário (deploys da Vercel também estavam com limite de 24 h).
- Dados legais (razão social, CNPJ, sede, e-mail, encarregado LGPD, foro, registro CVM): o proprietário preenche nas variáveis `NEXT_PUBLIC_LEGAL_*` da Vercel.

## ⚖️ Requer avaliação jurídica profissional
- Uso de "Consultoria financeira" no slogan, na página inicial e na descrição do site: consultoria de valores mobiliários exige registro na CVM (Resolução CVM 19/2021). O site já declara caráter educacional; avaliar a redação.
- Política de reembolso e termos sem os dados do fornecedor (Decreto 7.962/2013, CDC).

## ❌ Pendente (próximos ciclos)
- Curva de juros: diferenciar Tesouro × DI futuro × zero-cupom; interpolação de vértices.
- Calendário: aplicar os dias úteis reais também às demais ferramentas (hoje só à vista × parcelado e Tesouro com cupons usam datas).
- ✅ IFIX e curva de juros futuros (DI1) no ar em 21/12/2026 (fonte: serviço público de cotações da B3, atraso de 15 min; IFIX com reserva no Yahoo). Seção /indicadores#juros-futuros e faixa de cotações. (IPCA-15, INPC, IGP-M, TR, PIB, desemprego e Focus entraram no painel macro de /indicadores em 17/12/2026.)
- ✅ Revisão de cursos (8), aulas (42) e indicadores (68) em 17/12/2026: 39 quizzes conferidos (respostas corretas); exemplos numéricos recalculados; corrigidos a aula de taxa equivalente (conta exata 108,1% × rápida 109,1%; quiz agora pede o equivalente exato, 98,7%) e o come-cotas (fundos fechados desde 2024, Lei 14.754/2023). ⚠️ Lei 15.588/2026 segue 🔒 sem texto oficial verificado aqui.
- Newsletter: validar números com o mesmo instantâneo de dados e testar envio só em ambiente de teste.
- ✅ FinAgent: conferência automática dos números (lib/agent/verify.ts) desde 21/12/2026. Cada R$ e % da resposta precisa vir das ferramentas, da pergunta, das regras (IR, FGC) ou de conta direta entre eles; o chat mostra o selo e lista o que não tem origem. Bateria em produção: `node scripts/finagent-eval.mjs` (limite de 20 perguntas a cada 10 min por IP). Encontrados e corrigidos: diferenças feitas de cabeça (agora vêm prontas da ferramenta), poupança tratada como 6% fixo (agora usa a taxa oficial com TR) e nome interno de ferramenta no texto.
- Termômetro da bolsa (widget da home) segue com a variação da lista da brapi (300 ações): rotulado com a hora da leitura; avaliar fonte intradiária.
- Segurança: ativar no painel do Supabase a proteção contra senhas vazadas (Auth → Password security; ação do proprietário). ✅ Cancelamento da newsletter agora só por link assinado (HMAC), token do aparelho da inscrição ou sessão da conta; e-mail digitado não cancela mais (17/12/2026). Quando o envio por e-mail existir, usar `unsubscribeUrl()` no rodapé e `listUnsubscribeHeaders()` (RFC 8058) nos cabeçalhos — hoje o site não envia e-mails.
- Tesouro com cupons: a apuração oficial do IR sobre cupons (custo de aquisição) e a taxa de custódia da B3 não foram conferidas em fonte oficial (Tesouro Direto bloqueado no ambiente) — o simulador marca o IR como estimativa.
- Desempenho (Core Web Vitals, Safari/iPhone).
