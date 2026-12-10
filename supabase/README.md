# Supabase: login (e-mail, Google, Apple) e banco de dados

1. Crie um projeto grátis em https://supabase.com/dashboard (região **South America (São Paulo)**).
2. **SQL Editor → New query**: cole `migrations/001_monixing.sql` e clique em **Run**. Repita com
   `migrations/002_investor_profiles.sql` (perfil de investidor e preferências salvos em “Montar carteira”).
3. **Project Settings → API**: copie a URL, a chave `anon`/publishable e a `service_role`/secret para as variáveis
   da Vercel (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) e faça um novo deploy.
4. **Authentication → URL Configuration**: Site URL = endereço do site; Redirect URLs = `https://SEU-DOMINIO/auth/callback`.
5. **Authentication → Sign In / Providers**:
   - Google: crie um "OAuth client ID" (Web) no Google Cloud Console, com o redirect
     `https://<ref>.supabase.co/auth/v1/callback`, e cole Client ID e Secret.
   - Apple: precisa de conta Apple Developer (paga). Crie Services ID + chave "Sign in with Apple" e cole no Supabase.
6. Monitorar: **Table Editor** (`profiles`, `investor_profiles`, `newsletter_subscribers`) e **Authentication → Users**.
