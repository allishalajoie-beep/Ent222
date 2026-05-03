-- Optional: run after profiles_relationships_rls.sql so linked users can read each other’s names on /bindings.
-- Parents see teachers; students see teacher/parent; teachers see parents of their students.

drop policy if exists "profiles_select_student_linked_teacher" on public.profiles;
drop policy if exists "profiles_select_student_linked_parent" on public.profiles;
drop policy if exists "profiles_select_teacher_linked_via_parent" on public.profiles;
drop policy if exists "profiles_select_parent_linked_via_teacher" on public.profiles;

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
