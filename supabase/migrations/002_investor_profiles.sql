-- Monixing: perfil de investidor e preferências salvos pelo próprio cliente em "Montar carteira".
-- Rode no Supabase depois do 001: SQL Editor → New query → cole este arquivo → Run.
-- Só é gravado quando a pessoa logada clica em "Salvar na minha conta" (consentimento, LGPD art. 7º, I).

create table if not exists public.investor_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,  -- excluir a conta apaga o perfil

  -- Resultado do estudo
  profile text not null check (profile in ('conservador', 'cons-mod', 'moderado', 'mod-arr', 'arrojado')),
  score smallint not null check (score between 0 and 100),
  capacity smallint not null check (capacity between 0 and 100),
  tolerance smallint not null check (tolerance between 0 and 100),
  allocation jsonb not null,             -- % por classe: pos, rf, acoes, fiis, intl, cripto

  -- Situação financeira (R$ e faixas)
  age_band smallint,                     -- 0 até 24 · 1 25-34 · 2 35-49 · 3 50-64 · 4 65+
  monthly_income numeric(14, 2),
  monthly_expenses numeric(14, 2),
  emergency_reserve numeric(14, 2),
  income_stability smallint,             -- 0 instável · 1 variável · 2 CLT · 3 servidor/aposentado
  dependents smallint,
  debts smallint,                        -- 0 nenhuma · 1 financiamento em dia · 2 dívida cara

  -- Objetivo
  goal smallint,                         -- 0 segurança · 1 bem · 2 renda passiva · 3 aposentadoria · 4 crescimento
  horizon_years smallint,
  initial_amount numeric(14, 2),
  monthly_contribution numeric(14, 2),
  target_amount numeric(14, 2),
  withdrawals smallint,

  -- Preferências
  pref_income boolean,                   -- prefere renda recorrente
  pref_tax_exempt boolean,
  pref_international boolean,
  pref_crypto boolean,

  answers jsonb not null check (pg_column_size(answers) < 4096),  -- todas as respostas, para reabrir o questionário
  consent_at timestamptz not null default now(),
  policy_version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.investor_profiles enable row level security;

-- Cada pessoa só lê, grava e apaga o próprio perfil
drop policy if exists "investidor: ler o próprio" on public.investor_profiles;
create policy "investidor: ler o próprio" on public.investor_profiles for select using (auth.uid() = user_id);
drop policy if exists "investidor: criar o próprio" on public.investor_profiles;
create policy "investidor: criar o próprio" on public.investor_profiles for insert with check (auth.uid() = user_id);
drop policy if exists "investidor: editar o próprio" on public.investor_profiles;
create policy "investidor: editar o próprio" on public.investor_profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "investidor: apagar o próprio" on public.investor_profiles;
create policy "investidor: apagar o próprio" on public.investor_profiles for delete using (auth.uid() = user_id);
