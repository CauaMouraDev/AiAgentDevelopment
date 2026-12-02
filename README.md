# Monixing — Fix your pocket!

Site da consultoria financeira **Monixing**, com o agente de IA **FinAgent AI** integrado.

## O que tem no site

| Página | Conteúdo |
|---|---|
| `/` | Apresentação, Selic/CDI/IPCA do dia, serviços, inscrição na newsletter |
| `/carteira` | Questionário de perfil → alocação de referência por classe de ativo + simulador de juros compostos (bruto, líquido e real) |
| `/oportunidades` | Radar: renda fixa comparada com o CDI do dia, ações, FIIs e criptos com cotação ao vivo |
| `/indicadores` | Glossário: Selic, CDI, IPCA, P/L, P/VP, ROE, DY, EV/EBITDA, vacância, Sharpe... |
| `/newsletter` | **Monixing Daily**, newsletter diária escrita pelo agente com dados oficiais e notícias com fonte |
| `/agente` | Chat em tela cheia com o FinAgent AI (também disponível no botão flutuante em todas as páginas) |

## FinAgent AI

Roda no servidor (`app/api/chat`) com a API do Claude (modelo `claude-opus-5-5`), usando o prompt definido
pela Monixing (`lib/agent/system-prompt.ts`) e estas ferramentas (`lib/agent/tools.ts`):

- `indicadores_macro` — Selic, CDI e IPCA oficiais (Banco Central, SGS)
- `calcular_juros_compostos` — com aportes, IR regressivo/isento e inflação
- `comparar_renda_fixa` — CDB, LCI/LCA, Tesouro, prefixado e IPCA+ no mesmo prazo
- `consultar_cotacao` — ações/FIIs/ETFs da B3 (brapi.dev)
- `consultar_cripto` — criptoativos em reais (CoinGecko)
- `web_search` — notícias recentes (ferramenta do servidor da Anthropic)

Os cálculos são feitos por código (`lib/finance.ts`), não pelo modelo, e cada resultado traz as premissas usadas.
Quando uma fonte falha, o site e o agente mostram "indisponível" em vez de estimar.
Se o modelo recusar um pedido, a API tenta novamente em um modelo alternativo (`fallbacks: "default"`).

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # preencha ANTHROPIC_API_KEY (e BRAPI_TOKEN para cotações completas)
npm run dev
```

Acesse http://localhost:3000.

## Variáveis de ambiente

| Variável | Obrigatória | Uso |
|---|---|---|
| `ANTHROPIC_API_KEY` | Sim | FinAgent AI e newsletter |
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

- `content/radar.ts` — ativos acompanhados no radar e na newsletter
- `content/indicadores.ts` — textos do glossário
- `content/site.ts` — WhatsApp, e-mail e Instagram exibidos no botão "Fale com um consultor"
- `components/PortfolioBuilder.tsx` — perguntas do perfil e carteiras de referência
- `app/globals.css` — cores e tipografia (paleta dos gráficos validada para daltonismo)

## Antes de ir ao ar

- Revise os textos e as carteiras de referência com o responsável técnico da consultoria (regras da CVM para
  consultoria e para comunicação com investidores).
- O limite de perguntas por IP (`lib/rate-limit.ts`) é em memória; com várias instâncias, use Redis/Upstash.
- Configure limites de gasto na sua conta da Anthropic.
