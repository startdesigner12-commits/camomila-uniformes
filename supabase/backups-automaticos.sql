-- Camomila Uniformes — backups automáticos na nuvem (1 por dia, o app guarda os últimos 30)
-- Rodar uma vez no Supabase: SQL Editor → New query → colar tudo → Run.
create table if not exists public.malharia_backups (
  id bigint generated always as identity primary key,
  workspace text not null,
  day text not null,
  payload text not null,
  records int,
  auto boolean default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists malharia_backups_ws on public.malharia_backups (workspace, created_at desc);
alter table public.malharia_backups enable row level security;
drop policy if exists backups_member on public.malharia_backups;
create policy backups_member on public.malharia_backups for all to authenticated
  using (malharia_is_member(workspace)) with check (malharia_is_member(workspace));
