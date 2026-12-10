/**
 * Configuração do Supabase (banco de dados e login).
 * Defina na Vercel (Settings → Environment Variables) e no .env.local:
 *  - NEXT_PUBLIC_SUPABASE_URL       URL do projeto (https://<ref>.supabase.co)
 *  - NEXT_PUBLIC_SUPABASE_ANON_KEY  chave pública "anon" (ou "publishable"); protegida pelas regras RLS do banco
 *  - SUPABASE_SERVICE_ROLE_KEY      chave secreta, SÓ no servidor (newsletter e exclusão de conta). Nunca com NEXT_PUBLIC_.
 * A integração Supabase do Marketplace da Vercel cria essas variáveis sozinha no projeto (também aceitamos
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY e SUPABASE_SECRET_KEY, os nomes novos das chaves).
 * Sem essas variáveis, o login aparece como "em configuração" e a newsletter usa o arquivo local.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const supabaseEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
