begin;

-- A user may create a separate (for example test) workspace only if they
-- already administer at least one workspace. Ordinary members cannot
-- create workspaces for themselves.
create or replace function private.create_workspace(p_name text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
set row_security = off
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if not exists (
    select 1
    from public.workspace_members wm
    where wm.user_id = v_user_id
      and wm.role in ('owner', 'admin')
  ) then
    raise exception using errcode = '42501', message = 'Workspace administrator access required';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
    raise exception using errcode = '22023', message = 'Workspace name must contain 1 to 120 characters';
  end if;

  insert into public.workspaces(name)
  values (btrim(p_name))
  returning id into v_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (v_workspace_id, v_user_id, 'owner');

  return v_workspace_id;
end;
$$;

commit;
