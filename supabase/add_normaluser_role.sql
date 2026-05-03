-- Adds "normaluser" role:
-- - same student-side app permissions for mood/journal/messages
-- - excluded from connection flows (relationships and /bindings behavior in app)

do $$
begin
  alter type public.user_role add value if not exists 'normaluser';
exception
  when duplicate_object then null;
end $$;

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
  elsif role_text = 'normaluser' then
    r := 'normaluser'::public.user_role;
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

drop policy if exists "mood_insert_student" on public.mood_checkins;
create policy "mood_insert_student"
  on public.mood_checkins for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('student'::public.user_role, 'normaluser'::public.user_role)
    )
  );

drop policy if exists "journal_insert_student" on public.journal_entries;
create policy "journal_insert_student"
  on public.journal_entries for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('student'::public.user_role, 'normaluser'::public.user_role)
    )
  );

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

drop policy if exists "messages_insert_student" on public.messages;
create policy "messages_insert_student"
  on public.messages for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('student'::public.user_role, 'normaluser'::public.user_role)
    )
  );
