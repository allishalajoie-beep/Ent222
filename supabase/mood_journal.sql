-- Run once in Supabase SQL Editor (Dashboard → SQL → New query).
-- Then run profiles_relationships_rls.sql for auth, relationships, and stricter RLS.

create table if not exists public.mood_checkins (
  id uuid primary key default gen_random_uuid(),
  mood text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'New entry',
  content text not null default '',
  created_at timestamptz not null default now()
);

alter table public.mood_checkins enable row level security;
alter table public.journal_entries enable row level security;

drop policy if exists "mood_checkins_select_anon" on public.mood_checkins;
drop policy if exists "mood_checkins_insert_anon" on public.mood_checkins;
drop policy if exists "journal_entries_select_anon" on public.journal_entries;
drop policy if exists "journal_entries_insert_anon" on public.journal_entries;

create policy "mood_checkins_select_anon"
  on public.mood_checkins for select
  to anon
  using (true);

create policy "mood_checkins_insert_anon"
  on public.mood_checkins for insert
  to anon
  with check (true);

create policy "journal_entries_select_anon"
  on public.journal_entries for select
  to anon
  using (true);

create policy "journal_entries_insert_anon"
  on public.journal_entries for insert
  to anon
  with check (true);
