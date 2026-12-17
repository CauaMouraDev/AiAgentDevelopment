# Supabase: banco de dados e login (e-mail, Google, Apple)

O código já está pronto. Faltam só os passos que precisam da sua conta (ninguém mais deve ver as chaves).

## 1. Conectar o banco na Vercel (≈ 3 min)

1. Vercel → projeto **monixing** → aba **Storage** → **Create Database** → **Supabase** → **Continue**.
2. Região **South America (São Paulo)**, plano **Free**, nome `monixing` → **Create**.
3. Em **Connect Project**, marque o projeto **monixing** e os ambientes **Production** e **Preview** → **Connect**.
   A integração cria sozinha as variáveis `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` e `POSTGRES_URL_NON_POOLING` no projeto, sem você copiar nenhuma chave.
4. **Deployments** → no último deploy, **⋯ → Redeploy**. No log do build aparece `[migrate] ok: 001_monixing.sql`
   e `002_investor_profiles.sql`: as tabelas são criadas automaticamente a cada deploy (os scripts são idempotentes).

## 2. Endereços de retorno do login

Supabase (botão **Open in Supabase** na aba Storage da Vercel) → **Authentication → URL Configuration**:
- **Site URL**: `https://monixing.vercel.app` (ou o seu domínio)
- **Redirect URLs**: `https://monixing.vercel.app/auth/callback` (e, se usar domínio próprio, o mesmo caminho nele)

## 3. Google (grátis, ≈ 5 min)

1. https://console.cloud.google.com → crie um projeto → **APIs e serviços → Tela de consentimento OAuth**
   (tipo Externo, nome Monixing, seu e-mail de suporte, domínio `monixing.vercel.app`) → publique.
2. **Credenciais → Criar credenciais → ID do cliente OAuth → Aplicativo da Web**.
   Em **URIs de redirecionamento autorizados** cole: `https://zlibakuisxkgkopvppcb.supabase.co/auth/v1/callback`
   (o `<ref>` está na URL do projeto Supabase; o próprio Supabase mostra esse endereço na tela do Google).
3. Supabase → **Authentication → Sign In / Providers → Google** → ative, cole **Client ID** e **Client Secret** → **Save**.

## 4. Apple (requer Apple Developer Program, US$ 99/ano)

1. https://developer.apple.com/account → **Identifiers** → crie um **App ID** com "Sign in with Apple" e um
   **Services ID** (ex.: `br.monixing.web`) com domínio `<ref>.supabase.co` e retorno
   `https://zlibakuisxkgkopvppcb.supabase.co/auth/v1/callback`.
2. **Keys** → crie uma chave com "Sign in with Apple" e baixe o arquivo `.p8` (guarde: só baixa uma vez).
3. Supabase → **Providers → Apple** → ative, informe o Services ID, Team ID, Key ID e o conteúdo do `.p8`.
   O segredo gerado pela Apple vale 6 meses: renove antes de vencer.

## 5. Monitorar

Supabase → **Table Editor** (`profiles`, `investor_profiles`, `workspaces`, `newsletter_subscribers`), **Storage** (bucket `avatars`, fotos de perfil) e **Authentication → Users**.

Para a pessoa conectar Google e Apple a uma conta já existente (aba Segurança em Minha conta), ative **Authentication → Sign In / Providers → Allow manual linking**.

> Rodar as migrações manualmente (opcional): SQL Editor → cole `migrations/001_monixing.sql`, depois `002_investor_profiles.sql`, `003_account_workspaces.sql` e `004_avatars_storage.sql` → Run.

## Link de cancelamento da newsletter

O cancelamento usa um token HMAC do e-mail (`lib/unsubscribe.ts`). A chave é `NEWSLETTER_UNSUBSCRIBE_SECRET`, se você criar essa variável na Vercel; sem ela, é derivada (de mão única) da `SUPABASE_SERVICE_ROLE_KEY`. Trocar qualquer uma das duas invalida os links já enviados.
