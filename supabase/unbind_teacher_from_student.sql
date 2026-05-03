create or replace function public.unbind_teacher_from_student (p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid ();
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;

  if (select role from public.profiles where id = me) is distinct from 'teacher'::public.user_role then
    raise exception 'Only teachers can unbind students';
  end if;

  update public.relationships
  set teacher_id = null,
      updated_at = now ()
  where student_id = p_student_id
    and teacher_id = me;
end;
$$;

grant execute on function public.unbind_teacher_from_student (uuid) to authenticated;
