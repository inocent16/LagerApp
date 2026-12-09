begin;

create extension if not exists pgtap with schema extensions;

select plan(22);

-- Core schema
select has_table('public', 'workspaces', 'workspaces table exists');
select has_table('public', 'workspace_members', 'workspace_members table exists');
select has_table('public', 'locations', 'locations table exists');
select has_table('public', 'products', 'products table exists');
select has_table('public', 'stock_items', 'stock_items table exists');
select has_table('public', 'stock_movements', 'stock_movements table exists');

-- Tenant isolation is enabled on every exposed application table.
select ok(
  (select count(*) = 6
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'r'
     and c.relname in (
       'workspaces', 'workspace_members', 'locations',
       'products', 'stock_items', 'stock_movements'
     )
     and c.relrowsecurity),
  'RLS is enabled on all six application tables'
);

-- Identity and numeric precision.
select ok(
  (select i.indnullsnotdistinct
   from pg_index i
   join pg_constraint c on c.conindid = i.indexrelid
   where c.conname = 'stock_items_identity_unique'),
  'stock item identity treats NULL expiry dates as equal'
);

select ok(
  (select format_type(a.atttypid, a.atttypmod) = 'numeric(14,3)'
   from pg_attribute a
   where a.attrelid = 'public.stock_items'::regclass
     and a.attname = 'quantity'
     and not a.attisdropped),
  'stock quantity is NUMERIC(14,3)'
);

select ok(
  (select count(*) = 2
   from pg_constraint
   where conrelid = 'public.stock_items'::regclass
     and contype = 'f'),
  'stock items have workspace-scoped location and product foreign keys'
);

-- Privilege boundary.
select ok(
  not has_table_privilege('anon', 'public.workspaces', 'select'),
  'anon cannot read workspace data'
);

select ok(
  not has_table_privilege('authenticated', 'public.stock_items', 'update'),
  'authenticated clients cannot directly update stock quantities'
);

select ok(
  not has_table_privilege('authenticated', 'public.stock_movements', 'insert'),
  'authenticated clients cannot forge movement history'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.transfer_stock(uuid,uuid,uuid,numeric,uuid,text)',
    'execute'
  ),
  'anon cannot execute the stock transfer RPC'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.add_stock(uuid,uuid,uuid,text,date,numeric,uuid,text)',
    'execute'
  ),
  'anon cannot execute the stock intake RPC'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.remove_stock(uuid,uuid,numeric,uuid,text)',
    'execute'
  ),
  'anon cannot execute the stock removal RPC'
);

-- Public wrappers must remain SECURITY INVOKER.
select ok(
  (select not p.prosecdef
   from pg_proc p
   where p.oid = 'public.create_workspace(text)'::regprocedure),
  'workspace creation wrapper is SECURITY INVOKER'
);

select ok(
  (select not p.prosecdef
   from pg_proc p
   where p.oid = 'public.add_stock(uuid,uuid,uuid,text,date,numeric,uuid,text)'::regprocedure),
  'stock intake wrapper is SECURITY INVOKER'
);

select ok(
  (select not p.prosecdef
   from pg_proc p
   where p.oid = 'public.remove_stock(uuid,uuid,numeric,uuid,text)'::regprocedure),
  'stock removal wrapper is SECURITY INVOKER'
);

select ok(
  (select not p.prosecdef
   from pg_proc p
   where p.oid = 'public.transfer_stock(uuid,uuid,uuid,numeric,uuid,text)'::regprocedure),
  'stock transfer wrapper is SECURITY INVOKER'
);

-- Expected policy presence.
select ok(
  (select count(*) >= 1 from pg_policies
   where schemaname = 'public' and tablename = 'stock_movements'),
  'stock movement history has an RLS policy'
);

select ok(
  (select count(*) >= 1 from pg_policies
   where schemaname = 'public' and tablename = 'workspace_members'),
  'workspace membership has RLS policies'
);

select * from finish();
rollback;
