-- Folga para várias pessoas: convites, ajudantes, pedidos de ajuda e notificações.
-- Corre depois de supabase.sql. Pode correr-se mais do que uma vez.

-- ---------- Convites ----------
-- Quem convida cria um código de uso único, válido 14 dias, para o e-mail da pessoa convidada.
create table if not exists public.convites (
  codigo text primary key check (codigo ~ '^[A-Z0-9]{8}$'),
  ajudante uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome_ajudante text not null check (length(nome_ajudante) between 1 and 60),
  nome text not null check (length(nome) between 1 and 60),
  email text not null check (email = lower(email) and email like '%@%'),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '14 days',
  usado_por uuid references auth.users (id) on delete set null,
  usado_em timestamptz
);
alter table public.convites enable row level security;
revoke all on public.convites from anon, authenticated;
grant select, insert, delete on public.convites to authenticated;
drop policy if exists "quem convida" on public.convites;
create policy "quem convida" on public.convites for all to authenticated
  using ((select auth.uid()) = ajudante) with check ((select auth.uid()) = ajudante);

-- ---------- Ajudantes ----------
-- Criado ao aceitar o convite, sem permissões. Só o dono dá (e retira) a autorização.
create table if not exists public.ajudantes (
  dono uuid not null references auth.users (id) on delete cascade,
  ajudante uuid not null references auth.users (id) on delete cascade,
  nome_dono text not null default '',
  nome_ajudante text not null default '',
  nivel text check (nivel in ('ver', 'registar', 'configurar')),
  aceite_em timestamptz,
  criado_em timestamptz not null default now(),
  primary key (dono, ajudante)
);
alter table public.ajudantes enable row level security;
revoke all on public.ajudantes from anon, authenticated;
grant select, delete on public.ajudantes to authenticated;
grant update (nivel, aceite_em) on public.ajudantes to authenticated;
drop policy if exists "ver" on public.ajudantes;
create policy "ver" on public.ajudantes for select to authenticated
  using ((select auth.uid()) in (dono, ajudante));
drop policy if exists "dono autoriza" on public.ajudantes;
create policy "dono autoriza" on public.ajudantes for update to authenticated
  using ((select auth.uid()) = dono) with check ((select auth.uid()) = dono);
drop policy if exists "qualquer um sai" on public.ajudantes;
create policy "qualquer um sai" on public.ajudantes for delete to authenticated
  using ((select auth.uid()) in (dono, ajudante));

-- Autorização de um ajudante sobre um dono. Security definer para não depender da RLS de ajudantes.
create or replace function public.pode_ajudar(p_dono uuid, p_escrever boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ajudantes a
    where a.dono = p_dono and a.ajudante = (select auth.uid()) and a.aceite_em is not null
      and a.nivel is not null and (not p_escrever or a.nivel in ('registar', 'configurar')));
$$;
revoke all on function public.pode_ajudar(uuid, boolean) from public, anon;
grant execute on function public.pode_ajudar(uuid, boolean) to authenticated;

-- O documento de quem autorizou passa a poder ser lido (e, com «registar» ou «configurar», alterado) pelo ajudante.
-- A regra "dono" de supabase.sql continua igual.
drop policy if exists "ajudante le" on public.documentos;
create policy "ajudante le" on public.documentos for select to authenticated
  using (public.pode_ajudar(user_id, false));
drop policy if exists "ajudante altera" on public.documentos;
create policy "ajudante altera" on public.documentos for update to authenticated
  using (public.pode_ajudar(user_id, true)) with check (public.pode_ajudar(user_id, true));

-- Antes de entrar: quem convidou e se o convite ainda vale. Não mostra o e-mail.
create or replace function public.ver_convite(p_codigo text)
returns table (ajudante text, nome text, valido boolean) language sql stable security definer set search_path = '' as $$
  select c.nome_ajudante, c.nome, c.usado_em is null and c.expira_em > now()
  from public.convites c where c.codigo = upper(p_codigo);
$$;
revoke all on function public.ver_convite(text) from public;
grant execute on function public.ver_convite(text) to anon, authenticated;

-- Depois de entrar: liga a pessoa a quem a convidou (ainda sem autorização) e gasta o convite.
create or replace function public.aceitar_convite(p_codigo text)
returns text language plpgsql security definer set search_path = '' as $$
declare c public.convites; eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta primeiro.'; end if;
  select * into c from public.convites where codigo = upper(p_codigo) for update;
  if not found then raise exception 'Este convite não existe. Peça um link novo.'; end if;
  if c.usado_por = eu then return c.nome_ajudante; end if;
  if c.usado_em is not null then raise exception 'Este convite já foi usado. Peça um link novo.'; end if;
  if c.expira_em < now() then raise exception 'Este convite expirou. Peça um link novo.'; end if;
  if c.ajudante = eu then raise exception 'Este convite é seu: envie-o à pessoa que quer ajudar.'; end if;
  insert into public.ajudantes (dono, ajudante, nome_dono, nome_ajudante) values (eu, c.ajudante, c.nome, c.nome_ajudante)
    on conflict (dono, ajudante) do nothing;
  update public.convites set usado_por = eu, usado_em = now() where codigo = c.codigo;
  return c.nome_ajudante;
end $$;
revoke all on function public.aceitar_convite(text) from public, anon;
grant execute on function public.aceitar_convite(text) to authenticated;

-- ---------- Pedidos de ajuda ----------
create table if not exists public.pedidos_ajuda (
  id uuid primary key default gen_random_uuid(),
  dono uuid not null default auth.uid() references auth.users (id) on delete cascade,
  texto text not null check (length(texto) between 1 and 1000),
  criado_em timestamptz not null default now(),
  resolvido_em timestamptz
);
alter table public.pedidos_ajuda enable row level security;
revoke all on public.pedidos_ajuda from anon, authenticated;
grant select, insert on public.pedidos_ajuda to authenticated;
grant update (resolvido_em) on public.pedidos_ajuda to authenticated;
drop policy if exists "dono pede" on public.pedidos_ajuda;
create policy "dono pede" on public.pedidos_ajuda for all to authenticated
  using ((select auth.uid()) = dono) with check ((select auth.uid()) = dono);
drop policy if exists "ajudante ve" on public.pedidos_ajuda;
create policy "ajudante ve" on public.pedidos_ajuda for select to authenticated
  using (exists (select 1 from public.ajudantes a where a.dono = pedidos_ajuda.dono and a.ajudante = (select auth.uid())));
drop policy if exists "ajudante resolve" on public.pedidos_ajuda;
create policy "ajudante resolve" on public.pedidos_ajuda for update to authenticated
  using (exists (select 1 from public.ajudantes a where a.dono = pedidos_ajuda.dono and a.ajudante = (select auth.uid())));

-- ---------- Notificações ----------
create table if not exists public.subscricoes_push (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chaves jsonb not null,
  criado_em timestamptz not null default now()
);
alter table public.subscricoes_push enable row level security;
revoke all on public.subscricoes_push from anon, authenticated;
grant select, insert, update, delete on public.subscricoes_push to authenticated;
drop policy if exists "dono" on public.subscricoes_push;
create policy "dono" on public.subscricoes_push for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ---------- Apagar a conta ----------
-- Apaga o utilizador; o documento, os convites, as ajudas e as subscrições vão atrás (on delete cascade).
create or replace function public.apagar_conta()
returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke all on function public.apagar_conta() from public, anon;
grant execute on function public.apagar_conta() to authenticated;

-- ---------- Registo só com convite ----------
-- Hook «Before User Created»: recusa contas novas cujo e-mail não tem um convite válido.
-- Ligar em Authentication > Hooks > Before User Created > Postgres > public.so_com_convite.
create or replace function public.so_com_convite(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if exists (select 1 from public.convites c where c.email = e and c.usado_em is null and c.expira_em > now()) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'A Folga só aceita contas novas com convite. Peça um link a quem a convidou e entre com o e-mail desse convite.'));
end $$;
revoke all on function public.so_com_convite(jsonb) from public, anon, authenticated;
grant execute on function public.so_com_convite(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
grant select on public.convites to supabase_auth_admin;
drop policy if exists "hook de registo" on public.convites;
create policy "hook de registo" on public.convites for select to supabase_auth_admin using (true);

-- ---------- Lembretes de hora a hora ----------
-- Segredos que só a função «avisar» lê (com a chave de serviço). As chaves VAPID são criadas pela função na primeira chamada.
create table if not exists public.folga_segredos (nome text primary key, valor text not null);
alter table public.folga_segredos enable row level security;
revoke all on public.folga_segredos from anon, authenticated;
-- A função «avisar» usa o papel service_role: os projetos novos não lhe dão acesso automático às tabelas novas.
grant select, insert on public.folga_segredos to service_role;
grant select on public.documentos, public.ajudantes, public.pedidos_ajuda to service_role;
grant select, delete on public.subscricoes_push to service_role;
insert into public.folga_segredos values ('cron', encode(extensions.gen_random_bytes(32), 'hex')) on conflict (nome) do nothing;

create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('folga-lembretes') where exists (select 1 from cron.job where jobname = 'folga-lembretes');
select cron.schedule('folga-lembretes', '0 * * * *', $cron$
  select net.http_post(
    url := 'https://dlefgvnwhxrkocjnmahi.supabase.co/functions/v1/avisar',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-folga-cron', (select valor from public.folga_segredos where nome = 'cron')),
    body := '{"tipo":"lembretes"}'::jsonb,
    timeout_milliseconds := 30000)
$cron$);
