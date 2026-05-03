-- Profiles, relationships, and RLS for student / teacher / parent.
--
-- Prerequisite: tables public.mood_checkins and public.journal_entries must exist.
-- Run supabase/mood_journal.sql first, then run this script in the SQL Editor.
--
-- After migration, clear legacy rows without student_id (optional):
--   delete from public.mood_checkins where student_id is null;
--   delete from public.journal_entries where student_id is null;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type public.user_role as enum ('student', 'teacher', 'parent');
  end if;
end$$;

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'student',
  full_name text,
  identity_code text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- identity_code: stable random if not provided (app may set on insert)
alter table public.profiles
  alter column identity_code set default lower(replace(gen_random_uuid()::text, '-', ''));

create index if not exists profiles_role_idx on public.profiles (role);

-- ---------------------------------------------------------------------------
-- relationships: one row per student; teacher & parent optional until bound
-- ---------------------------------------------------------------------------
create table if not exists public.relationships (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  teacher_id uuid references public.profiles (id) on delete set null,
  parent_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint relationships_one_per_student unique (student_id)
);

create index if not exists relationships_teacher_idx on public.relationships (teacher_id);
create index if not exists relationships_parent_idx on public.relationships (parent_id);

-- ---------------------------------------------------------------------------
-- Mood / journal: add student_id (backfill not applied — remove old anon rows if any)
-- ---------------------------------------------------------------------------
alter table public.mood_checkins
  add column if not exists student_id uuid references public.profiles (id) on delete cascade;

alter table public.journal_entries
  add column if not exists student_id uuid references public.profiles (id) on delete cascade;

create index if not exists mood_checkins_student_idx on public.mood_checkins (student_id);
create index if not exists journal_entries_student_idx on public.journal_entries (student_id);

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER for RLS; avoid recursion)
-- ---------------------------------------------------------------------------
create or replace function public.is_teacher_of (p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.relationships r
    where r.student_id = p_student
      and r.teacher_id = (select auth.uid())
  );
$$;

create or replace function public.is_parent_of (p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.relationships r
    where r.student_id = p_student
      and r.parent_id = (select auth.uid())
  );
$$;

create or replace function public.can_view_student_row (p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_student is not null
    and (
      p_student = (select auth.uid())
      or public.is_teacher_of (p_student)
      or public.is_parent_of (p_student)
    );
$$;

-- ---------------------------------------------------------------------------
-- New user → profile row (default role student; set role via signup metadata in app)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user ()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.user_role;
  role_text text;
begin
  -- Avoid ::user_role on raw metadata (invalid/empty values abort the auth txn).
  role_text := lower(trim(coalesce(new.raw_user_meta_data->>'role', '')));

  if role_text = 'teacher' then
    r := 'teacher'::public.user_role;
  elsif role_text = 'parent' then
    r := 'parent'::public.user_role;
  else
    r := 'student'::public.user_role;
  end if;

  insert into public.profiles (id, role, full_name, identity_code)
  values (
    new.id,
    r,
    nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), ''),
    lower(replace(gen_random_uuid()::text, '-', ''))
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user ();

-- ---------------------------------------------------------------------------
-- Binding via identity_code (optional RPCs for app)
-- ---------------------------------------------------------------------------
create or replace function public.bind_teacher_to_student (p_student_identity_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  sid uuid;
  me uuid := auth.uid ();
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;

  if (select role from public.profiles where id = me) is distinct from 'teacher'::public.user_role then
    raise exception 'Only teachers can bind as teacher';
  end if;

  select p.id into sid
  from public.profiles p
  where p.identity_code = p_student_identity_code
    and p.role = 'student'::public.user_role;

  if sid is null then
    raise exception 'Student not found for this identity code';
  end if;

  insert into public.relationships (student_id, teacher_id)
  values (sid, me)
  on conflict (student_id) do update
    set teacher_id = excluded.teacher_id,
        updated_at = now();
end;
$$;

create or replace function public.bind_parent_to_student (p_student_identity_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  sid uuid;
  me uuid := auth.uid ();
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;

  if (select role from public.profiles where id = me) is distinct from 'parent'::public.user_role then
    raise exception 'Only parents can bind as parent';
  end if;

  select p.id into sid
  from public.profiles p
  where p.identity_code = p_student_identity_code
    and p.role = 'student'::public.user_role;

  if sid is null then
    raise exception 'Student not found for this identity code';
  end if;

  insert into public.relationships (student_id, parent_id)
  values (sid, me)
  on conflict (student_id) do update
    set parent_id = excluded.parent_id,
        updated_at = now();
end;
$$;

grant execute on function public.bind_teacher_to_student (text) to authenticated;
grant execute on function public.bind_parent_to_student (text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: profiles
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_as_teacher" on public.profiles;
drop policy if exists "profiles_select_as_parent" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "profiles_select_as_teacher"
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1
      from public.relationships r
      where r.student_id = profiles.id
        and r.teacher_id = (select auth.uid())
    )
  );

create policy "profiles_select_as_parent"
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1
      from public.relationships r
      where r.student_id = profiles.id
        and r.parent_id = (select auth.uid())
    )
  );

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Manual profile insert (e.g. before trigger runs) — usually unnecessary if trigger exists
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- RLS: relationships
-- ---------------------------------------------------------------------------
alter table public.relationships enable row level security;

drop policy if exists "relationships_select_participants" on public.relationships;
drop policy if exists "relationships_insert_teacher" on public.relationships;
drop policy if exists "relationships_insert_parent" on public.relationships;
drop policy if exists "relationships_update_participants" on public.relationships;

create policy "relationships_select_participants"
  on public.relationships for select
  to authenticated
  using (
    student_id = (select auth.uid())
    or teacher_id = (select auth.uid())
    or parent_id = (select auth.uid())
  );

create policy "relationships_insert_teacher"
  on public.relationships for insert
  to authenticated
  with check (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = student_id and p.role = 'student'::public.user_role
    )
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'teacher'::public.user_role
    )
  );

create policy "relationships_insert_parent"
  on public.relationships for insert
  to authenticated
  with check (
    parent_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = student_id and p.role = 'student'::public.user_role
    )
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'parent'::public.user_role
    )
  );

create policy "relationships_update_participants"
  on public.relationships for update
  to authenticated
  using (
    student_id = (select auth.uid())
    or teacher_id = (select auth.uid())
    or parent_id = (select auth.uid())
  )
  with check (
    student_id = (select auth.uid())
    or teacher_id = (select auth.uid())
    or parent_id = (select auth.uid())
  );

-- ---------------------------------------------------------------------------
-- RLS: mood_checkins & journal_entries (authenticated only; drop anon)
-- ---------------------------------------------------------------------------
alter table public.mood_checkins enable row level security;
alter table public.journal_entries enable row level security;

drop policy if exists "mood_checkins_select_anon" on public.mood_checkins;
drop policy if exists "mood_checkins_insert_anon" on public.mood_checkins;
drop policy if exists "journal_entries_select_anon" on public.journal_entries;
drop policy if exists "journal_entries_insert_anon" on public.journal_entries;

drop policy if exists "mood_select_visible" on public.mood_checkins;
drop policy if exists "mood_insert_student" on public.mood_checkins;
drop policy if exists "journal_select_visible" on public.journal_entries;
drop policy if exists "journal_insert_student" on public.journal_entries;

create policy "mood_select_visible"
  on public.mood_checkins for select
  to authenticated
  using (public.can_view_student_row (student_id));

create policy "mood_insert_student"
  on public.mood_checkins for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'student'::public.user_role
    )
  );

create policy "journal_select_visible"
  on public.journal_entries for select
  to authenticated
  using (public.can_view_student_row (student_id));

create policy "journal_insert_student"
  on public.journal_entries for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'student'::public.user_role
    )
  );
