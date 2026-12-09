-- Newsletter sign-ups from the home page "Subscribe" form.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
create table if not exists public.subscribers (
  id bigint generated always as identity primary key,
  email text not null unique,
  name text,
  organization text,
  role text,
  source text,
  created_at timestamptz not null default now()
);
alter table public.subscribers enable row level security;
-- Visitors can add themselves, but nobody can read the list from the website.
drop policy if exists "anyone can subscribe" on public.subscribers;
create policy "anyone can subscribe" on public.subscribers for insert to anon, authenticated with check (true);
