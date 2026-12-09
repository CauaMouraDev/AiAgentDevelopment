-- Monixing: perfis de usuário e inscritos da newsletter.
-- Rode no Supabase: SQL Editor → New query → cole este arquivo → Run.

-- Perfil público de cada conta (criado automaticamente no cadastro)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  provider text,                       -- email, google ou apple
  terms_version text,                  -- versão dos Termos/Política aceita no cadastro
  terms_accepted_at timestamptz,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Cada pessoa só vê e edita o próprio perfil
drop policy if exists "perfil: ler o próprio" on public.profiles;
create policy "perfil: ler o próprio" on public.profiles for select using (auth.uid() = id);
drop policy if exists "perfil: editar o próprio" on public.profiles;
create policy "perfil: editar o próprio" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Cria o perfil quando uma conta nasce (e-mail, Google ou Apple)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, provider, terms_version, terms_accepted_at)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce(new.raw_app_meta_data ->> 'provider', 'email'),
    new.raw_user_meta_data ->> 'terms_version',
    case when new.raw_user_meta_data ? 'terms_version' then now() end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Inscritos da newsletter (só o servidor, com a chave service_role, lê e grava)
create table if not exists public.newsletter_subscribers (
  email text primary key,
  consent_at timestamptz not null default now(),
  policy_version text not null
);
alter table public.newsletter_subscribers enable row level security;
-- Sem políticas: ninguém acessa pelo navegador; a chave service_role do servidor ignora o RLS.
