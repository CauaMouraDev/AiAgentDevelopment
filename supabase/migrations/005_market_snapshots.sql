-- Monixing: última leitura real de cada fonte de mercado (Banco Central, brapi, CoinGecko...).
-- Quando a fonte cai, o site mostra esta leitura com a data em que foi obtida, em vez de "indisponível".
-- Só o servidor (chave service_role) lê e grava: RLS ligado e sem políticas.
create table if not exists public.market_snapshots (
  key text primary key check (char_length(key) <= 300),
  body jsonb not null,
  saved_at timestamptz not null default now()
);
alter table public.market_snapshots enable row level security;
