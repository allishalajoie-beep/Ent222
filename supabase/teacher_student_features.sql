-- Incremental migration: teacher resources + journal feedback + RLS.
-- Use when you already have reset_full_schema applied but without these tables.
-- Safe to run once; uses IF NOT EXISTS where possible.

create table if not exists public.teacher_resources (
  id uuid primary key default gen_random_uuid (),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  url text not null,
  resource_type text,
  created_at timestamptz not null default now ()
);

create index if not exists teacher_resources_teacher_idx on public.teacher_resources (teacher_id);

create table if not exists public.journal_teacher_feedback (
  id uuid primary key default gen_random_uuid (),
  journal_entry_id uuid not null references public.journal_entries (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  comment text not null default '',
  created_at timestamptz not null default now (),
  updated_at timestamptz not null default now (),
  constraint journal_teacher_feedback_one_per_entry unique (journal_entry_id)
);

create index if not exists journal_teacher_feedback_teacher_idx on public.journal_teacher_feedback (teacher_id);

alter table public.teacher_resources enable row level security;
alter table public.journal_teacher_feedback enable row level security;

drop policy if exists "teacher_resources_select_own" on public.teacher_resources;
drop policy if exists "teacher_resources_select_as_student" on public.teacher_resources;
drop policy if exists "teacher_resources_insert" on public.teacher_resources;
drop policy if exists "teacher_resources_update" on public.teacher_resources;
drop policy if exists "teacher_resources_delete" on public.teacher_resources;

create policy "teacher_resources_select_own"
  on public.teacher_resources for select to authenticated
  using (teacher_id = (select auth.uid()));

create policy "teacher_resources_select_as_student"
  on public.teacher_resources for select to authenticated
  using (
    exists (
      select 1 from public.relationships r
      where r.student_id = (select auth.uid())
        and r.teacher_id = teacher_resources.teacher_id
    )
  );

create policy "teacher_resources_insert"
  on public.teacher_resources for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'teacher'::public.user_role
    )
  );

create policy "teacher_resources_update"
  on public.teacher_resources for update to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

create policy "teacher_resources_delete"
  on public.teacher_resources for delete to authenticated
  using (teacher_id = (select auth.uid()));

drop policy if exists "journal_feedback_select" on public.journal_teacher_feedback;
drop policy if exists "journal_feedback_insert" on public.journal_teacher_feedback;
drop policy if exists "journal_feedback_update" on public.journal_teacher_feedback;
drop policy if exists "journal_feedback_delete" on public.journal_teacher_feedback;

create policy "journal_feedback_select"
  on public.journal_teacher_feedback for select to authenticated
  using (
    teacher_id = (select auth.uid())
    or exists (
      select 1 from public.journal_entries je
      where je.id = journal_teacher_feedback.journal_entry_id
        and je.student_id = (select auth.uid())
    )
  );

create policy "journal_feedback_insert"
  on public.journal_teacher_feedback for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.journal_entries je
      inner join public.relationships r
        on r.student_id = je.student_id and r.teacher_id = (select auth.uid())
      where je.id = journal_teacher_feedback.journal_entry_id
    )
  );

create policy "journal_feedback_update"
  on public.journal_teacher_feedback for update to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

create policy "journal_feedback_delete"
  on public.journal_teacher_feedback for delete to authenticated
  using (teacher_id = (select auth.uid()));
