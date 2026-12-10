create table public.tastings (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry jsonb not null check (jsonb_typeof(entry) = 'object' and octet_length(entry::text) <= 16000),
  created_at timestamptz not null default now()
);
create index tastings_owner_created_idx on public.tastings (user_id, created_at desc);
alter table public.tastings enable row level security;
revoke all on public.tastings from public, anon, authenticated;
grant select, insert (id,entry), update (id,entry) on public.tastings to authenticated;
create policy "Read own tastings" on public.tastings for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Add own tastings" on public.tastings for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Revise own tastings" on public.tastings for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
