-- Monixing: dados extras do perfil, preferências e espaços de gestão (pessoal, família, empresa).
-- Idempotente: pode rodar várias vezes.

-- Perfil: só o necessário, tudo opcional além do nome
alter table public.profiles add column if not exists display_name text check (char_length(display_name) <= 40);
alter table public.profiles add column if not exists phone text check (char_length(phone) <= 20);
alter table public.profiles add column if not exists city text check (char_length(city) <= 60);
alter table public.profiles add column if not exists state text check (char_length(state) <= 2);
alter table public.profiles add column if not exists default_mode text check (default_mode in ('pessoal', 'familia', 'empresa'));
alter table public.profiles add column if not exists email_tips boolean not null default false;
alter table public.profiles add column if not exists reduce_motion boolean not null default false;

-- Espaços de gestão: cada pessoa pode ter vários (ex.: o pessoal e o da empresa)
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  mode text not null check (mode in ('pessoal', 'familia', 'empresa')),
  name text not null check (char_length(name) between 1 and 60),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 65536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists workspaces_owner_idx on public.workspaces (owner_id);

alter table public.workspaces enable row level security;
drop policy if exists "espaço: ler os próprios" on public.workspaces;
create policy "espaço: ler os próprios" on public.workspaces for select using (auth.uid() = owner_id);
drop policy if exists "espaço: criar" on public.workspaces;
create policy "espaço: criar" on public.workspaces for insert with check (auth.uid() = owner_id);
drop policy if exists "espaço: editar os próprios" on public.workspaces;
create policy "espaço: editar os próprios" on public.workspaces for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "espaço: apagar os próprios" on public.workspaces;
create policy "espaço: apagar os próprios" on public.workspaces for delete using (auth.uid() = owner_id);
