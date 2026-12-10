-- An unguessable 256-bit session token is held in a secure HttpOnly cookie.
-- Postgres stores only its derived journal ID. Missing or malformed keys yield NULL.
create function public.guest_journal_id() returns uuid
language sql stable security invoker set search_path = ''
as $$
  with input as (
    select current_setting('request.headers', true)::jsonb ->> 'x-journal-session' as token
  )
  select case when token ~ '^[0-9a-f]{64}$' then
    substr(encode(sha256(convert_to('second-pour:' || token, 'UTF8')), 'hex'),1,32)::uuid
  end from input;
$$;
revoke all on function public.guest_journal_id() from public;
grant execute on function public.guest_journal_id() to anon;
create table public.guest_tastings (
  id uuid not null,
  user_id uuid not null default public.guest_journal_id(),
  entry jsonb not null check (jsonb_typeof(entry) = 'object' and octet_length(entry::text) <= 16000),
  created_at timestamptz not null default now(),
  primary key (user_id,id)
);
create index guest_tastings_owner_created_idx on public.guest_tastings (user_id,created_at desc);
alter table public.guest_tastings enable row level security;
revoke all on public.guest_tastings from public, anon, authenticated;
grant select, insert (id,entry), update (id,entry) on public.guest_tastings to anon;
create policy "Guest reads own entries" on public.guest_tastings for select to anon
using ((select public.guest_journal_id()) = user_id);
create policy "Guest adds own entries" on public.guest_tastings for insert to anon
with check ((select public.guest_journal_id()) = user_id);
create policy "Guest edits own entries" on public.guest_tastings for update to anon
using ((select public.guest_journal_id()) = user_id) with check ((select public.guest_journal_id()) = user_id);
