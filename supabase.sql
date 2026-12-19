-- Um documento por utilizador. Cada pessoa só vê e altera o seu.
create table if not exists public.documentos (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  dados jsonb not null,
  versao bigint not null default 1,
  atualizado_em timestamptz not null default now()
);
alter table public.documentos enable row level security;
revoke all on public.documentos from anon;
grant select, insert, update, delete on public.documentos to authenticated;
drop policy if exists "dono" on public.documentos;
create policy "dono" on public.documentos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
