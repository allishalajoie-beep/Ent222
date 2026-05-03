-- =============================================================================
-- FULL RESET + REBUILD — Student Support App (Supabase / Postgres)
-- =============================================================================
-- identity_code defaults use gen_random_uuid() (built-in PG13+), not pgcrypto’s
-- gen_random_bytes — avoids "function gen_random_bytes does not exist" when
-- the pgcrypto extension is not enabled.
-- =============================================================================
-- ⚠️  Destroys ALL rows in: profiles, relationships, mood_checkins,
--     journal_entries, messages (public schema). Does NOT delete auth.users —
--     remove users in Dashboard → Authentication if you need a clean slate.
--
-- Run as a single script in: Supabase Dashboard → SQL → New query → Run
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tear down (order: trigger → functions → tables → enum)
-- ---------------------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;

drop function if exists public.handle_new_user () cascade;
drop function if exists public.bind_teacher_to_student (text) cascade;
drop function if exists public.bind_parent_to_student (text) cascade;
drop function if exists public.is_teacher_of (uuid) cascade;
drop function if exists public.is_parent_of (uuid) cascade;
drop function if exists public.can_view_student_row (uuid) cascade;

drop table if exists public.journal_teacher_feedback cascade;
drop table if exists public.messages cascade;
drop table if exists public.mood_checkins cascade;
drop table if exists public.journal_entries cascade;
drop table if exists public.teacher_resources cascade;
drop table if exists public.relationships cascade;
drop table if exists public.profiles cascade;

drop type if exists public.user_role cascade;

-- ---------------------------------------------------------------------------
-- 2. Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('student', 'teacher', 'parent');

-- ---------------------------------------------------------------------------
-- 3. Core tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'student',
  full_name text,
  identity_code text not null unique
    default lower(replace(gen_random_uuid()::text, '-', '')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);

create table public.relationships (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  teacher_id uuid references public.profiles (id) on delete set null,
  parent_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint relationships_one_per_student unique (student_id)
);

create index relationships_teacher_idx on public.relationships (teacher_id);
create index relationships_parent_idx on public.relationships (parent_id);

create table public.mood_checkins (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  mood text not null,
  created_at timestamptz not null default now()
);

create index mood_checkins_student_idx on public.mood_checkins (student_id);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'New entry',
  content text not null default '',
  created_at timestamptz not null default now()
);

create index journal_entries_student_idx on public.journal_entries (student_id);

create table public.journal_teacher_feedback (
  id uuid primary key default gen_random_uuid (),
  journal_entry_id uuid not null references public.journal_entries (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  comment text not null default '',
  created_at timestamptz not null default now (),
  updated_at timestamptz not null default now (),
  constraint journal_teacher_feedback_one_per_entry unique (journal_entry_id)
);

create index journal_teacher_feedback_teacher_idx on public.journal_teacher_feedback (teacher_id);

-- Chat messages (student-scoped; app inserts user + assistant rows per turn)
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  role text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create index messages_student_idx on public.messages (student_id);

create table public.teacher_resources (
  id uuid primary key default gen_random_uuid (),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  url text not null,
  resource_type text,
  created_at timestamptz not null default now ()
);

create index teacher_resources_teacher_idx on public.teacher_resources (teacher_id);

-- ---------------------------------------------------------------------------
-- 4. Helper functions (SECURITY DEFINER)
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
-- 5. New auth user → profile (safe role parsing)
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

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user ();

-- ---------------------------------------------------------------------------
-- 6. Binding RPCs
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
-- 7. RLS: profiles
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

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

create policy "profiles_select_student_linked_teacher"
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1 from public.relationships r
      where r.student_id = (select auth.uid())
        and r.teacher_id = profiles.id
    )
  );

create policy "profiles_select_student_linked_parent"
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1 from public.relationships r
      where r.student_id = (select auth.uid())
        and r.parent_id = profiles.id
    )
  );

create policy "profiles_select_teacher_linked_via_parent"
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1 from public.relationships r
      where r.parent_id = (select auth.uid())
        and r.teacher_id = profiles.id
    )
  );

create policy "profiles_select_parent_linked_via_teacher"
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1 from public.relationships r
      where r.teacher_id = (select auth.uid())
        and r.parent_id = profiles.id
    )
  );

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 8. RLS: relationships
-- ---------------------------------------------------------------------------
alter table public.relationships enable row level security;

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
-- 9. RLS: mood_checkins, journal_entries, messages
-- ---------------------------------------------------------------------------
alter table public.mood_checkins enable row level security;
alter table public.journal_entries enable row level security;
alter table public.messages enable row level security;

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

create policy "messages_select_visible"
  on public.messages for select
  to authenticated
  using (public.can_view_student_row (student_id));

create policy "messages_insert_student"
  on public.messages for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'student'::public.user_role
    )
  );

-- ---------------------------------------------------------------------------
-- 10. RLS: teacher_resources & journal_teacher_feedback
-- ---------------------------------------------------------------------------
alter table public.teacher_resources enable row level security;
alter table public.journal_teacher_feedback enable row level security;

create policy "teacher_resources_select_own"
  on public.teacher_resources for select
  to authenticated
  using (teacher_id = (select auth.uid()));

create policy "teacher_resources_select_as_student"
  on public.teacher_resources for select
  to authenticated
  using (
    exists (
      select 1
      from public.relationships r
      where r.student_id = (select auth.uid())
        and r.teacher_id = teacher_resources.teacher_id
    )
  );

create policy "teacher_resources_insert"
  on public.teacher_resources for insert
  to authenticated
  with check (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'teacher'::public.user_role
    )
  );

create policy "teacher_resources_update"
  on public.teacher_resources for update
  to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

create policy "teacher_resources_delete"
  on public.teacher_resources for delete
  to authenticated
  using (teacher_id = (select auth.uid()));

create policy "journal_feedback_select"
  on public.journal_teacher_feedback for select
  to authenticated
  using (
    teacher_id = (select auth.uid())
    or exists (
      select 1
      from public.journal_entries je
      where je.id = journal_teacher_feedback.journal_entry_id
        and je.student_id = (select auth.uid())
    )
  );

create policy "journal_feedback_insert"
  on public.journal_teacher_feedback for insert
  to authenticated
  with check (
    teacher_id = (select auth.uid())
    and exists (
      select 1
      from public.journal_entries je
      inner join public.relationships r
        on r.student_id = je.student_id and r.teacher_id = (select auth.uid())
      where je.id = journal_teacher_feedback.journal_entry_id
    )
  );

create policy "journal_feedback_update"
  on public.journal_teacher_feedback for update
  to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

create policy "journal_feedback_delete"
  on public.journal_teacher_feedback for delete
  to authenticated
  using (teacher_id = (select auth.uid()));

-- =============================================================================
-- Done. Optional: Authentication → Users → delete test users, then re-register.
-- =============================================================================
