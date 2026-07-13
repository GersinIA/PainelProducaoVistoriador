-- Migration: tabela de metas por vistoriador (cruzamento do Painel de Produção).
-- Rodar no SQL Editor do projeto Supabase do Qualidade (itinlyjnsvbvyqfatnsd),
-- schema `starcheck` (mesmo dos painéis). Idempotente.

create table if not exists starcheck.meta_vistoriador (
  id             bigint generated always as identity primary key,
  empresa_id     bigint not null references starcheck.empresa(id),
  ym             text   not null,                       -- 'AAAA-MM'
  vistoriador_id bigint references starcheck.vistoriador(id),
  vistoriador_nome text,                                -- redundância p/ casar no backfill
  unidade_id     bigint references starcheck.unidade(id),
  tipo           text check (tipo in ('FIXO','MÓVEL')),
  meta_mensal    integer default 0,
  dias_uteis     integer default 0,
  updated_at     timestamptz default now(),
  unique (empresa_id, ym, vistoriador_id)
);
create index if not exists meta_vist_emp_ym on starcheck.meta_vistoriador (empresa_id, ym);

-- Tool interno: acesso via anon key (mesmo padrão das outras telas).
alter table starcheck.meta_vistoriador enable row level security;
drop policy if exists meta_vist_all on starcheck.meta_vistoriador;
create policy meta_vist_all on starcheck.meta_vistoriador
  for all to anon, authenticated using (true) with check (true);

grant usage on schema starcheck to anon, authenticated;
grant all on starcheck.meta_vistoriador to anon, authenticated;
grant usage, select on all sequences in schema starcheck to anon, authenticated;

-- recarrega o cache do PostgREST p/ a tabela aparecer na API
notify pgrst, 'reload schema';
