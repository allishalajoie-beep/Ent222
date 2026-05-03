-- Fix: signup failures + gen_random_bytes missing (pgcrypto not enabled).
-- identity_code now uses gen_random_uuid() (built-in PG13+), not gen_random_bytes.
-- Run this in Supabase SQL Editor.

do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'public' and table_name = 'profiles'
  ) then
    alter table public.profiles
      alter column identity_code set default lower(replace(gen_random_uuid()::text, '-', ''));
  end if;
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
  -- Safe parsing only — never cast arbitrary text to enum in one step.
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
    -- 12 hex chars; vanishingly rare collision vs unique(identity_code)
    lower(replace(gen_random_uuid()::text, '-', ''))
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Trigger should already point at this function; re-apply if needed:
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user ();
