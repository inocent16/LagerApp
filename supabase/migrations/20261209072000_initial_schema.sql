-- LagerApp V0.1 – initial database schema
-- PostgreSQL 17+. Apply only through the reviewed Supabase migration workflow.

begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Supabase changed the default exposure of newly-created public tables in 2026.
-- Do not depend on project-level defaults: explicitly make future objects private.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema public
  revoke all on tables from anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema public
  revoke all on sequences from anon, authenticated, service_role;
-- Schema-scoped revokes do not remove PostgreSQL's global PUBLIC EXECUTE
-- default for functions, so revoke that separately for both object owners.
alter default privileges for role postgres
  revoke execute on functions from public;
alter default privileges for role supabase_admin
  revoke execute on functions from public;
alter default privileges for role supabase_admin in schema public
  revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema private
  revoke all on tables from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema private
  revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema private
  revoke all on tables from public, anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema private
  revoke execute on functions from public, anon, authenticated, service_role;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member'
    check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index workspace_members_user_id_idx
  on public.workspace_members(user_id, workspace_id);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  code text check (code is null or char_length(btrim(code)) between 1 and 40),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);

create index locations_workspace_active_idx
  on public.locations(workspace_id, is_active, name);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 180),
  manufacturer text check (manufacturer is null or char_length(btrim(manufacturer)) <= 180),
  description text check (description is null or char_length(description) <= 4000),
  unit text not null check (char_length(btrim(unit)) between 1 and 24),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);

create index products_workspace_active_name_idx
  on public.products(workspace_id, is_active, name);

create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  location_id uuid not null,
  product_id uuid not null,
  batch_number text not null
    check (char_length(btrim(batch_number)) between 1 and 120),
  expiry_date date,
  quantity numeric(14,3) not null check (quantity > 0 and quantity <> 'NaN'::numeric),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stock_items_location_workspace_fk
    foreign key (workspace_id, location_id)
    references public.locations(workspace_id, id) on delete restrict,
  constraint stock_items_product_workspace_fk
    foreign key (workspace_id, product_id)
    references public.products(workspace_id, id) on delete restrict,
  constraint stock_items_identity_unique
    unique nulls not distinct
      (workspace_id, location_id, product_id, batch_number, expiry_date)
);

create index stock_items_workspace_location_idx
  on public.stock_items(workspace_id, location_id, product_id);

create index stock_items_expiry_idx
  on public.stock_items(workspace_id, expiry_date)
  where expiry_date is not null;

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  product_id uuid not null,
  movement_type text not null check (movement_type in ('receipt', 'transfer', 'removal')),
  source_stock_item_id uuid,
  batch_number text not null,
  expiry_date date,
  from_location_id uuid,
  to_location_id uuid,
  quantity numeric(14,3) not null check (quantity > 0 and quantity <> 'NaN'::numeric),
  unit text not null check (char_length(btrim(unit)) between 1 and 24),
  actor_user_id uuid not null,
  idempotency_key uuid not null,
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  constraint stock_movements_shape_check check (
    (movement_type = 'receipt'
      and source_stock_item_id is null
      and from_location_id is null
      and to_location_id is not null)
    or
    (movement_type = 'transfer'
      and source_stock_item_id is not null
      and from_location_id is not null
      and to_location_id is not null
      and from_location_id <> to_location_id)
    or
    (movement_type = 'removal'
      and source_stock_item_id is not null
      and from_location_id is not null
      and to_location_id is null)
  ),
  constraint stock_movements_product_workspace_fk
    foreign key (workspace_id, product_id)
    references public.products(workspace_id, id) on delete restrict,
  constraint stock_movements_from_location_workspace_fk
    foreign key (workspace_id, from_location_id)
    references public.locations(workspace_id, id) on delete restrict,
  constraint stock_movements_to_location_workspace_fk
    foreign key (workspace_id, to_location_id)
    references public.locations(workspace_id, id) on delete restrict,
  constraint stock_movements_idempotency_unique
    unique (workspace_id, actor_user_id, idempotency_key)
);

create index stock_movements_workspace_created_idx
  on public.stock_movements(workspace_id, created_at desc);

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger workspaces_set_updated_at
before update on public.workspaces
for each row execute function private.set_updated_at();

create trigger locations_set_updated_at
before update on public.locations
for each row execute function private.set_updated_at();

create trigger products_set_updated_at
before update on public.products
for each row execute function private.set_updated_at();

create trigger stock_items_set_updated_at
before update on public.stock_items
for each row execute function private.set_updated_at();

-- A product's unit is the interpretation of every stock quantity. Prevent
-- changing it while any stock exists for the product.
create or replace function private.prevent_unit_change_with_stock()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog
as $function$
begin
  if new.unit is distinct from old.unit
     and exists (
       select 1
       from public.stock_items si
       where si.workspace_id = old.workspace_id
         and si.product_id = old.id
     ) then
    raise exception using
      errcode = '23514',
      message = 'Product unit cannot change while stock exists';
  end if;
  return new;
end;
$function$;

create trigger products_prevent_unit_change_with_stock
before update of unit on public.products
for each row execute function private.prevent_unit_change_with_stock();

-- These SECURITY DEFINER helpers are kept outside exposed schemas. They only
-- answer membership questions for the current JWT subject; callers cannot
-- supply an arbitrary user id.
create or replace function private.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
set row_security = off
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_workspace_role(
  p_workspace_id uuid,
  p_allowed_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
set row_security = off
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role = any (p_allowed_roles)
  );
$$;

-- Workspace creation is the only membership bootstrap path. The caller cannot
-- nominate an owner: the authenticated subject is always made the owner.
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

-- Transfer implementation. The public RPC wrapper below is SECURITY INVOKER;
-- this narrowly-scoped private function performs the privileged transaction.
create or replace function private.transfer_stock(
  p_workspace_id uuid,
  p_source_stock_item_id uuid,
  p_to_location_id uuid,
  p_quantity numeric,
  p_idempotency_key uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
set row_security = off
as $$
declare
  v_actor_id uuid := auth.uid();
  v_source public.stock_items%rowtype;
  v_existing public.stock_movements%rowtype;
  v_unit text;
  v_movement_id uuid;
  v_source_lock bigint;
  v_target_lock bigint;
  v_request_lock bigint;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if not private.is_workspace_member(p_workspace_id) then
    raise exception using errcode = '42501', message = 'Workspace access denied';
  end if;
  if p_source_stock_item_id is null or p_to_location_id is null
     or p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'Required transfer parameter is missing';
  end if;
  if p_quantity is null or p_quantity = 'NaN'::numeric or p_quantity <= 0 or p_quantity <> round(p_quantity, 3) then
    raise exception using errcode = '22023', message = 'Quantity must be positive with at most 3 decimal places';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception using errcode = '22023', message = 'Note must not exceed 1000 characters';
  end if;

  -- Serialize retries for the same workspace/user/key before touching stock.
  v_request_lock := pg_catalog.hashtextextended(
    pg_catalog.jsonb_build_array(p_workspace_id, v_actor_id, p_idempotency_key)::text, 0
  );
  perform pg_catalog.pg_advisory_xact_lock(v_request_lock);

  select * into v_existing
  from public.stock_movements
  where workspace_id = p_workspace_id
    and actor_user_id = v_actor_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.movement_type <> 'transfer'
       or v_existing.source_stock_item_id <> p_source_stock_item_id
       or v_existing.to_location_id <> p_to_location_id
       or v_existing.quantity <> p_quantity
       or v_existing.note is distinct from p_note then
      raise exception using errcode = '22023',
        message = 'Idempotency key was already used with a different transfer request';
    end if;
    return v_existing.id;
  end if;

  -- Read the immutable stock identity, then acquire both location/identity
  -- locks in numeric order. All transfer requests use this same lock ordering.
  select * into v_source
  from public.stock_items
  where id = p_source_stock_item_id
    and workspace_id = p_workspace_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Source stock item not found';
  end if;
  if v_source.location_id = p_to_location_id then
    raise exception using errcode = '22023', message = 'Source and target locations must differ';
  end if;

  v_source_lock := pg_catalog.hashtextextended(
    pg_catalog.jsonb_build_array(
      p_workspace_id, v_source.location_id, v_source.product_id,
      v_source.batch_number, v_source.expiry_date
    )::text, 0
  );
  v_target_lock := pg_catalog.hashtextextended(
    pg_catalog.jsonb_build_array(
      p_workspace_id, p_to_location_id, v_source.product_id,
      v_source.batch_number, v_source.expiry_date
    )::text, 0
  );

  if v_source_lock < v_target_lock then
    perform pg_catalog.pg_advisory_xact_lock(v_source_lock);
    perform pg_catalog.pg_advisory_xact_lock(v_target_lock);
  elsif v_source_lock > v_target_lock then
    perform pg_catalog.pg_advisory_xact_lock(v_target_lock);
    perform pg_catalog.pg_advisory_xact_lock(v_source_lock);
  else
    perform pg_catalog.pg_advisory_xact_lock(v_source_lock);
  end if;

  select * into v_source
  from public.stock_items
  where id = p_source_stock_item_id
    and workspace_id = p_workspace_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Source stock item no longer exists';
  end if;
  if v_source.quantity < p_quantity then
    raise exception using errcode = '22003', message = 'Insufficient stock';
  end if;

  -- Lock both location rows in a deterministic order so they cannot be
  -- archived concurrently while this transfer is being committed.
  perform 1
  from public.locations l
  where l.workspace_id = p_workspace_id
    and l.id in (v_source.location_id, p_to_location_id)
  order by l.id
  for share;

  if not exists (
    select 1 from public.locations l
    where l.id = v_source.location_id
      and l.workspace_id = p_workspace_id
      and l.is_active
  ) or not exists (
    select 1 from public.locations l
    where l.id = p_to_location_id
      and l.workspace_id = p_workspace_id
      and l.is_active
  ) then
    raise exception using errcode = '22023', message = 'Source and target locations must be active in this workspace';
  end if;

  select p.unit into v_unit
  from public.products p
  where p.id = v_source.product_id
    and p.workspace_id = p_workspace_id
    and p.is_active
  for share;

  if v_unit is null then
    raise exception using errcode = '22023', message = 'Product is missing or archived';
  end if;

  -- NULLS NOT DISTINCT on the identity constraint makes this conflict target
  -- merge rows with NULL expiry dates exactly as specified by the domain model.
  insert into public.stock_items(
    workspace_id, location_id, product_id, batch_number, expiry_date, quantity
  )
  values (
    p_workspace_id, p_to_location_id, v_source.product_id,
    v_source.batch_number, v_source.expiry_date, p_quantity
  )
  on conflict on constraint stock_items_identity_unique
  do update set
    quantity = public.stock_items.quantity + excluded.quantity,
    updated_at = pg_catalog.now();

  if v_source.quantity = p_quantity then
    delete from public.stock_items where id = v_source.id;
  else
    update public.stock_items
    set quantity = quantity - p_quantity
    where id = v_source.id;
  end if;

  insert into public.stock_movements(
    workspace_id, movement_type, product_id, source_stock_item_id, batch_number, expiry_date,
    from_location_id, to_location_id, quantity, unit, actor_user_id,
    idempotency_key, note
  )
  values (
    p_workspace_id, 'transfer', v_source.product_id, v_source.id, v_source.batch_number,
    v_source.expiry_date, v_source.location_id, p_to_location_id,
    p_quantity, v_unit, v_actor_id, p_idempotency_key, p_note
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$$;

-- Remove/consume stock through an audited, idempotent RPC.
-- An exact depletion deletes the stock row while retaining the movement snapshot.
create or replace function private.remove_stock(
  p_workspace_id uuid,
  p_source_stock_item_id uuid,
  p_quantity numeric,
  p_idempotency_key uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
set row_security = off
as $function$
declare
  v_actor_id uuid := auth.uid();
  v_source public.stock_items%rowtype;
  v_existing public.stock_movements%rowtype;
  v_unit text;
  v_movement_id uuid;
  v_identity_lock bigint;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if not private.is_workspace_member(p_workspace_id) then
    raise exception using errcode = '42501', message = 'Workspace access denied';
  end if;
  if p_source_stock_item_id is null or p_idempotency_key is null then
    raise exception using errcode = '22023', message = 'Required removal parameter is missing';
  end if;
  if p_quantity is null or p_quantity = 'NaN'::numeric or p_quantity <= 0 or p_quantity <> round(p_quantity, 3) then
    raise exception using errcode = '22023', message = 'Quantity must be positive with at most 3 decimal places';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception using errcode = '22023', message = 'Note must not exceed 1000 characters';
  end if;

  -- Serialize retries before the source row is read (it may be deleted by
  -- the original successful full removal).
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      pg_catalog.jsonb_build_array(p_workspace_id, v_actor_id, p_idempotency_key)::text, 0
    )
  );

  select * into v_existing
  from public.stock_movements
  where workspace_id = p_workspace_id
    and actor_user_id = v_actor_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.movement_type <> 'removal'
       or v_existing.source_stock_item_id <> p_source_stock_item_id
       or v_existing.quantity <> p_quantity
       or v_existing.note is distinct from p_note then
      raise exception using errcode = '22023',
        message = 'Idempotency key was already used with a different removal request';
    end if;
    return v_existing.id;
  end if;

  select * into v_source
  from public.stock_items
  where id = p_source_stock_item_id
    and workspace_id = p_workspace_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Source stock item not found';
  end if;

  -- Match the identity lock used by both add_stock and transfer_stock, so
  -- simultaneous changes to this identity are serialized consistently.
  v_identity_lock := pg_catalog.hashtextextended(
    pg_catalog.jsonb_build_array(
      p_workspace_id, v_source.location_id, v_source.product_id,
      v_source.batch_number, v_source.expiry_date
    )::text, 0
  );
  perform pg_catalog.pg_advisory_xact_lock(v_identity_lock);

  select * into v_source
  from public.stock_items
  where id = p_source_stock_item_id
    and workspace_id = p_workspace_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Source stock item no longer exists';
  end if;
  if v_source.quantity < p_quantity then
    raise exception using errcode = '22003', message = 'Insufficient stock';
  end if;

  -- Removal is also allowed for archived locations/products so existing
  -- stock can be consumed or cleared. Lock the references and snapshot unit.
  perform 1
  from public.locations l
  where l.id = v_source.location_id
    and l.workspace_id = p_workspace_id
  for share;

  select p.unit into v_unit
  from public.products p
  where p.id = v_source.product_id
    and p.workspace_id = p_workspace_id
  for share;

  if v_unit is null then
    raise exception using errcode = 'P0002', message = 'Product not found';
  end if;

  if v_source.quantity = p_quantity then
    delete from public.stock_items where id = v_source.id;
  else
    update public.stock_items
    set quantity = quantity - p_quantity
    where id = v_source.id;
  end if;

  insert into public.stock_movements(
    workspace_id, movement_type, product_id, source_stock_item_id, batch_number,
    expiry_date, from_location_id, to_location_id, quantity, unit,
    actor_user_id, idempotency_key, note
  )
  values (
    p_workspace_id, 'removal', v_source.product_id, v_source.id, v_source.batch_number,
    v_source.expiry_date, v_source.location_id, null, p_quantity, v_unit,
    v_actor_id, p_idempotency_key, p_note
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$function$;

-- Add/receive stock through an audited, idempotent RPC. Existing stock with
-- the same location/product/batch/expiry identity is merged atomically.
create or replace function private.add_stock(
  p_workspace_id uuid,
  p_location_id uuid,
  p_product_id uuid,
  p_batch_number text,
  p_expiry_date date,
  p_quantity numeric,
  p_idempotency_key uuid,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog
set row_security = off
as $function$
declare
  v_actor_id uuid := auth.uid();
  v_existing public.stock_movements%rowtype;
  v_unit text;
  v_movement_id uuid;
  v_lock bigint;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if not private.is_workspace_member(p_workspace_id) then
    raise exception using errcode = '42501', message = 'Workspace access denied';
  end if;
  if p_location_id is null or p_product_id is null or p_idempotency_key is null
     or p_batch_number is null or char_length(btrim(p_batch_number)) not between 1 and 120 then
    raise exception using errcode = '22023', message = 'Invalid stock identity or required parameter';
  end if;
  if p_quantity is null or p_quantity = 'NaN'::numeric or p_quantity <= 0 or p_quantity <> round(p_quantity, 3) then
    raise exception using errcode = '22023', message = 'Quantity must be positive with at most 3 decimal places';
  end if;
  if p_note is not null and char_length(p_note) > 1000 then
    raise exception using errcode = '22023', message = 'Note must not exceed 1000 characters';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      pg_catalog.jsonb_build_array(p_workspace_id, v_actor_id, p_idempotency_key)::text, 0
    )
  );

  select * into v_existing
  from public.stock_movements
  where workspace_id = p_workspace_id
    and actor_user_id = v_actor_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.movement_type <> 'receipt'
       or v_existing.to_location_id <> p_location_id
       or v_existing.product_id <> p_product_id
       or v_existing.batch_number <> btrim(p_batch_number)
       or v_existing.expiry_date is distinct from p_expiry_date
       or v_existing.quantity <> p_quantity
       or v_existing.note is distinct from p_note then
      raise exception using errcode = '22023',
        message = 'Idempotency key was already used with a different stock request';
    end if;
    return v_existing.id;
  end if;

  -- Acquire the same identity lock used by transfers before row locks.
  -- This keeps receipt/transfer lock ordering consistent.
  v_lock := pg_catalog.hashtextextended(
    pg_catalog.jsonb_build_array(
      p_workspace_id, p_location_id, p_product_id, btrim(p_batch_number), p_expiry_date
    )::text, 0
  );
  perform pg_catalog.pg_advisory_xact_lock(v_lock);

  perform 1
  from public.locations l
  where l.id = p_location_id and l.workspace_id = p_workspace_id
  for share;
  if not found or not exists (
    select 1 from public.locations l
    where l.id = p_location_id and l.workspace_id = p_workspace_id and l.is_active
  ) then
    raise exception using errcode = '22023', message = 'Location is missing or archived';
  end if;

  select p.unit into v_unit
  from public.products p
  where p.id = p_product_id and p.workspace_id = p_workspace_id and p.is_active
  for share;
  if v_unit is null then
    raise exception using errcode = '22023', message = 'Product is missing or archived';
  end if;

  insert into public.stock_items(
    workspace_id, location_id, product_id, batch_number, expiry_date, quantity
  )
  values (
    p_workspace_id, p_location_id, p_product_id, btrim(p_batch_number), p_expiry_date, p_quantity
  )
  on conflict on constraint stock_items_identity_unique
  do update set
    quantity = public.stock_items.quantity + excluded.quantity,
    updated_at = pg_catalog.now()
  ;

  insert into public.stock_movements(
    workspace_id, movement_type, product_id, source_stock_item_id, batch_number, expiry_date,
    from_location_id, to_location_id, quantity, unit, actor_user_id, idempotency_key, note
  )
  values (
    p_workspace_id, 'receipt', p_product_id, null, btrim(p_batch_number), p_expiry_date,
    null, p_location_id, p_quantity, v_unit, v_actor_id, p_idempotency_key, p_note
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$function$;

-- Only these invoker wrappers are exposed through the Data API.
create or replace function public.create_workspace(p_name text)
returns uuid
language sql
security invoker
set search_path = pg_catalog
as $$
  select private.create_workspace(p_name);
$$;

create or replace function public.add_stock(
  p_workspace_id uuid,
  p_location_id uuid,
  p_product_id uuid,
  p_batch_number text,
  p_expiry_date date,
  p_quantity numeric,
  p_idempotency_key uuid,
  p_note text default null
)
returns uuid
language sql
security invoker
set search_path = pg_catalog
as $function$
  select private.add_stock(
    p_workspace_id, p_location_id, p_product_id, p_batch_number,
    p_expiry_date, p_quantity, p_idempotency_key, p_note
  );
$function$;

create or replace function public.remove_stock(
  p_workspace_id uuid,
  p_source_stock_item_id uuid,
  p_quantity numeric,
  p_idempotency_key uuid,
  p_note text default null
)
returns uuid
language sql
security invoker
set search_path = pg_catalog
as $function$
  select private.remove_stock(
    p_workspace_id, p_source_stock_item_id, p_quantity, p_idempotency_key, p_note
  );
$function$;

create or replace function public.transfer_stock(
  p_workspace_id uuid,
  p_source_stock_item_id uuid,
  p_to_location_id uuid,
  p_quantity numeric,
  p_idempotency_key uuid,
  p_note text default null
)
returns uuid
language sql
security invoker
set search_path = pg_catalog
as $$
  select private.transfer_stock(
    p_workspace_id, p_source_stock_item_id, p_to_location_id,
    p_quantity, p_idempotency_key, p_note
  );
$$;

-- RLS is enabled on every table in the exposed public schema.
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.locations enable row level security;
alter table public.products enable row level security;
alter table public.stock_items enable row level security;
alter table public.stock_movements enable row level security;

create policy workspaces_select_member
on public.workspaces for select to authenticated
using ((select private.is_workspace_member(id)));

create policy workspaces_update_admin
on public.workspaces for update to authenticated
using ((select private.has_workspace_role(id, array['owner','admin'])))
with check ((select private.has_workspace_role(id, array['owner','admin'])));

create policy workspace_members_select_member
on public.workspace_members for select to authenticated
using ((select private.is_workspace_member(workspace_id)));

create policy workspace_members_insert_admin
on public.workspace_members for insert to authenticated
with check (
  (select private.has_workspace_role(workspace_id, array['owner','admin']))
  and role in ('admin', 'member')
);

create policy workspace_members_update_admin
on public.workspace_members for update to authenticated
using (
  (select private.has_workspace_role(workspace_id, array['owner','admin']))
  and role <> 'owner'
)
with check (
  (select private.has_workspace_role(workspace_id, array['owner','admin']))
  and role in ('admin', 'member')
);

create policy workspace_members_delete_admin
on public.workspace_members for delete to authenticated
using (
  (select private.has_workspace_role(workspace_id, array['owner','admin']))
  and role <> 'owner'
);

create policy locations_select_member
on public.locations for select to authenticated
using ((select private.is_workspace_member(workspace_id)));

create policy locations_insert_member
on public.locations for insert to authenticated
with check ((select private.is_workspace_member(workspace_id)));

create policy locations_update_member
on public.locations for update to authenticated
using ((select private.is_workspace_member(workspace_id)))
with check ((select private.is_workspace_member(workspace_id)));

create policy products_select_member
on public.products for select to authenticated
using ((select private.is_workspace_member(workspace_id)));

create policy products_insert_member
on public.products for insert to authenticated
with check ((select private.is_workspace_member(workspace_id)));

create policy products_update_member
on public.products for update to authenticated
using ((select private.is_workspace_member(workspace_id)))
with check ((select private.is_workspace_member(workspace_id)));

create policy stock_items_select_member
on public.stock_items for select to authenticated
using ((select private.is_workspace_member(workspace_id)));

create policy stock_movements_select_member
on public.stock_movements for select to authenticated
using ((select private.is_workspace_member(workspace_id)));

-- Table privileges are deliberately narrower than RLS policies.
grant select on public.workspaces to authenticated;
grant update (name) on public.workspaces to authenticated;
grant select, insert, delete on public.workspace_members to authenticated;
grant update (role) on public.workspace_members to authenticated;
grant select, insert on public.locations to authenticated;
grant update (name, code, is_active) on public.locations to authenticated;
grant select, insert on public.products to authenticated;
grant update (name, manufacturer, description, unit, is_active) on public.products to authenticated;
grant select on public.stock_items to authenticated;
-- Stock quantities are changed only by privileged, audited RPC operations.
-- Direct UPDATE is intentionally not granted in V0.1.
grant select on public.stock_movements to authenticated;

revoke all on public.workspaces, public.workspace_members, public.locations,
  public.products, public.stock_items, public.stock_movements
from anon, service_role;

revoke all on function private.set_updated_at() from public, anon, authenticated, service_role;
revoke all on function private.prevent_unit_change_with_stock() from public, anon, authenticated, service_role;
revoke all on function private.is_workspace_member(uuid) from public, anon;
revoke all on function private.has_workspace_role(uuid, text[]) from public, anon;
revoke all on function private.create_workspace(text) from public, anon;
revoke all on function private.transfer_stock(uuid, uuid, uuid, numeric, uuid, text)
  from public, anon;
revoke all on function private.add_stock(uuid, uuid, uuid, text, date, numeric, uuid, text)
  from public, anon;
revoke all on function private.remove_stock(uuid, uuid, numeric, uuid, text)
  from public, anon;

grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.has_workspace_role(uuid, text[]) to authenticated;
grant execute on function private.create_workspace(text) to authenticated;
grant execute on function private.transfer_stock(uuid, uuid, uuid, numeric, uuid, text)
  to authenticated;
grant execute on function private.add_stock(uuid, uuid, uuid, text, date, numeric, uuid, text)
  to authenticated;
grant execute on function private.remove_stock(uuid, uuid, numeric, uuid, text)
  to authenticated;

revoke all on function public.create_workspace(text) from public, anon;
revoke all on function public.transfer_stock(uuid, uuid, uuid, numeric, uuid, text)
  from public, anon;
revoke all on function public.add_stock(uuid, uuid, uuid, text, date, numeric, uuid, text)
  from public, anon;
revoke all on function public.remove_stock(uuid, uuid, numeric, uuid, text)
  from public, anon;
grant execute on function public.create_workspace(text) to authenticated;
grant execute on function public.add_stock(uuid, uuid, uuid, text, date, numeric, uuid, text)
  to authenticated;
grant execute on function public.remove_stock(uuid, uuid, numeric, uuid, text)
  to authenticated;
grant execute on function public.transfer_stock(uuid, uuid, uuid, numeric, uuid, text)
  to authenticated;

commit;
