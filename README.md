# Monixing — Fix your pocket!

Site da consultoria financeira **Monixing**, com o agente de IA **FinAgent AI** integrado.

## O que tem no site

| Página | Conteúdo |
|---|---|
| `/` | Apresentação, Selic/CDI/IPCA do dia, serviços, inscrição na newsletter |
| `/carteira` | Questionário de perfil → alocação de referência por classe de ativo + simulador de juros compostos (bruto, líquido e real) |
| `/investimentos` | Renda fixa com filtros por indexador (Selic, CDI, IPCA+, prefixado, poupança), produto (Tesouro, CDB, LCI, LCA, LC, debêntures, CRI, CRA) e prazo (até 1 ano, 1–3, 3–5, mais de 5), com rentabilidade bruta, líquida e real; renda variável com ~700 ações, FIIs, ETFs, BDRs, Fiagro, FI-Infra e 30 criptos |
| `/noticias` | Principais notícias do InfoMoney, Bloomberg Línea e Google News, com filtros por fonte, tema e busca |
| `/oportunidades` | Radar: renda fixa comparada com o CDI do dia, ações, FIIs e criptos com cotação ao vivo |
| `/indicadores` | Glossário: Selic, CDI, IPCA, P/L, P/VP, ROE, DY, EV/EBITDA, vacância, Sharpe... |
| `/newsletter` | **Monixing Daily**, newsletter diária escrita pelo agente com dados oficiais e as maiores notícias do dia, mais as manchetes ao vivo |
| `/agente` | Chat em tela cheia com o FinAgent AI (também disponível no botão flutuante em todas as páginas) |

## FinAgent AI

Roda no servidor (`app/api/chat`) com a API do Claude (modelo `claude-opus-5-5`), usando o prompt definido
pela Monixing (`lib/agent/system-prompt.ts`) e estas ferramentas (`lib/agent/tools.ts`):

- `indicadores_macro` — Selic, CDI e IPCA oficiais (Banco Central, SGS)
- `calcular_juros_compostos` — com aportes, IR regressivo/isento e inflação
- `comparar_renda_fixa` — CDB, LCI/LCA, Tesouro, prefixado e IPCA+ no mesmo prazo
- `consultar_cotacao` — ações/FIIs/ETFs da B3 (brapi.dev)
- `consultar_cripto` — criptoativos em reais (CoinGecko)
- `produtos_renda_fixa` — Tesouro Direto, poupança e ofertas cadastradas, com os mesmos filtros do site
- `ultimas_noticias` — manchetes do InfoMoney, Bloomberg Línea e Google News
- `web_search` — fatos que não estejam nas outras ferramentas (ferramenta do servidor da Anthropic)

## Fontes de dados

| Dado | Fonte | Atualização no site |
|---|---|---|
| Selic, CDI, IPCA, poupança | Banco Central (SGS) | 1 h (o BCB publica uma vez por dia) |
| Taxas e preços do Tesouro Direto | Tesouro Transparente (arquivo oficial) | 1 h |
| Ações, FIIs, ETFs, BDRs | brapi.dev | 5 min (lista e mapa do mercado) / 2 min (faixa e radar) |
| Criptos | CoinGecko | 1 min (faixa) / 2 min (lista) |
| Notícias | RSS do InfoMoney, Bloomberg Línea e Google News | 5 min |

As páginas abertas se atualizam sozinhas a cada minuto (com a aba visível), sem recarregar e sem perder filtros.
A brapi limita a 20 consultas por minuto; os intervalos acima ficam dentro disso. Cotações da B3 podem ter atraso
conforme o plano da brapi.

As notícias mostram só título, resumo curto e link para a matéria original.

Os cálculos são feitos por código (`lib/finance.ts`), não pelo modelo, e cada resultado traz as premissas usadas.
Quando uma fonte falha, o site e o agente mostram "indisponível" em vez de estimar.
Se o modelo recusar um pedido, a API tenta novamente em um modelo alternativo (`fallbacks: "default"`).

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # preencha GROQ_API_KEY (e BRAPI_TOKEN para cotações completas)
npm run dev
```

Acesse http://localhost:3000.

## Variáveis de ambiente

| Variável | Obrigatória | Uso |
|---|---|---|
| `GROQ_API_KEY` | Sim* | FinAgent AI e newsletter (Groq, prioridade) |
| `GROQ_MODEL` | Não | Modelo do Groq (padrão: o melhor disponível na conta) |
| `ANTHROPIC_API_KEY` | Sim* | Alternativa ao Groq (*basta uma das duas chaves) |
| `BRAPI_TOKEN` | Recomendada | Cotações da B3. Sem token, a brapi só responde PETR4, VALE3, ITUB4 e MGLU3 |
| `CRON_SECRET` | Para a newsletter | Protege `/api/newsletter`, chamado pelo agendamento diário |
| `NEXT_PUBLIC_SITE_URL` | Não | URL pública, para imagens de compartilhamento |

## Newsletter diária

`vercel.json` agenda `GET /api/newsletter` em dias úteis às 06:13 (horário de Brasília). A edição do dia fica em
cache por 24h e é exibida em `/newsletter`.

As inscrições são gravadas em `data/subscribers.json` (`app/api/newsletter/subscribe`). Isso funciona em servidor
próprio; em hospedagem serverless, troque por um banco de dados ou pela lista do seu provedor de e-mail
(Resend, Mailchimp, Brevo...), que também fará o envio por e-mail.

## Personalização

- `content/produtos.ts` — guia dos produtos de renda fixa e **ofertas de bancos/corretoras** (CDB, LCI, LCA,
  debêntures, CRI, CRA). Não existe fonte pública gratuita dessas taxas: a equipe cadastra cada oferta com a data
  e a fonte, e ela aparece automaticamente nos filtros e no FinAgent
- `content/radar.ts` — ativos acompanhados no radar e na newsletter
- `content/indicadores.ts` — textos do glossário
- `content/site.ts` — dados legais e canais de contato (preenchidos pelas variáveis `NEXT_PUBLIC_LEGAL_*` e `NEXT_PUBLIC_CONTATO_*` na Vercel)
- `components/PortfolioBuilder.tsx` — perguntas do perfil e carteiras de referência
- `app/globals.css` — cores e tipografia (paleta dos gráficos validada para daltonismo)

## Antes de ir ao ar

- Revise os textos e as carteiras de referência com o responsável técnico da consultoria (regras da CVM para
  consultoria e para comunicação com investidores).
- O limite de perguntas por IP (`lib/rate-limit.ts`) é em memória; com várias instâncias, use Redis/Upstash.
- Configure limites de gasto na sua conta da Anthropic.
- **Preencha os dados legais** pelas variáveis `NEXT_PUBLIC_LEGAL_*` na Vercel (lista em `content/site.ts`) e faça um novo
  deploy. Para site mantido por pessoa física, use `NEXT_PUBLIC_LEGAL_TIPO=pf`: o CNPJ some, o endereço fica opcional e o
  e-mail de contato serve de canal com o titular. Campos vazios aparecem como "(a informar)".
- **Newsletter na Vercel:** o disco é somente leitura, então as inscrições não são gravadas (o formulário responde
  com erro). Ligue um provedor de e-mail ou banco de dados em `lib/subscribers.ts` antes de divulgar o formulário.
- Revise Privacidade (`app/privacidade`), Termos (`app/termos`) e Reembolso (`app/reembolso`) com um advogado.

## Privacidade e acessibilidade

- Sem cookies e sem scripts de rastreamento; fontes hospedadas no próprio site (pacotes `@fontsource`).
- Armazenamento local só para preferências essenciais: `mx-cookie-ok` (aviso visto) e `mx-motion` (animações pausadas).
- Newsletter com consentimento explícito (caixa desmarcada), registro da data e da versão da política, e
  cancelamento em `/newsletter/cancelar`.
- Botão na faixa de cotações pausa animações e atualização automática (WCAG 2.2.2); atalho "Pular para o conteúdo";
  auditoria axe-core sem violações nas páginas principais.
