drop policy if exists "journal_delete_student" on public.journal_entries;

create policy "journal_delete_student"
  on public.journal_entries for delete
  to authenticated
  using (
    student_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('student'::public.user_role, 'normaluser'::public.user_role)
    )
  );
