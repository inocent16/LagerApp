begin;

create extension if not exists pgtap with schema extensions;

select plan(43);

-- Fixed test identities are safe because the entire test runs in a transaction.
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data
)
values
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
   'lagerapp-owner@test.invalid', '', now(), '{}'::jsonb, '{}'::jsonb),
  ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated',
   'lagerapp-outsider@test.invalid', '', now(), '{}'::jsonb, '{}'::jsonb);

-- Provision one initial admin workspace out-of-band. Subsequent workspaces
-- must be created by an owner/admin of an existing workspace.
insert into public.workspaces(id, name)
values ('99999999-9999-4999-8999-999999999999', 'Admin seed workspace');

insert into public.workspace_members(workspace_id, user_id, role)
values ('99999999-9999-4999-8999-999999999999',
        '11111111-1111-4111-8111-111111111111', 'owner');

create temporary table lagerapp_test_context (
  workspace_id uuid,
  location_a uuid,
  location_b uuid,
  product_id uuid,
  receipt_a uuid,
  receipt_b uuid,
  transfer_id uuid,
  partial_stock_id uuid,
  partial_removal_id uuid,
  full_stock_id uuid,
  full_removal_id uuid
);
grant all on lagerapp_test_context to authenticated;

-- Authenticate as the workspace owner.
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

insert into lagerapp_test_context(workspace_id)
select public.create_workspace('pgTAP workspace');

select ok(
  (select role = 'owner'
   from public.workspace_members
   where workspace_id = (select workspace_id from lagerapp_test_context)
     and user_id = auth.uid()),
  'workspace bootstrap creates the caller as owner'
);

-- A normal member must not be able to create another workspace.
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select throws_ok(
  $select public.create_workspace('Unauthorized workspace')$,
  '42501',
  'Workspace administrator access required',
  'workspace creation is restricted to existing owners and admins'
);
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

insert into public.locations(id, workspace_id, name)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   (select workspace_id from lagerapp_test_context), 'A'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   (select workspace_id from lagerapp_test_context), 'B');

insert into public.products(id, workspace_id, name, unit)
values (
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  (select workspace_id from lagerapp_test_context),
  'Test product',
  'piece'
);

-- Two distinct, idempotent stock receipts with the same NULL-expiry identity
-- must merge into one stock item.
update lagerapp_test_context
set receipt_a = public.add_stock(
  workspace_id,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'LOT-A',
  null::date,
  10,
  '10000000-0000-4000-8000-000000000001'
);
  
update lagerapp_test_context
set receipt_b = public.add_stock(
  workspace_id,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'LOT-A',
  null::date,
  5,
  '10000000-0000-4000-8000-000000000002'
);

select ok(
  (select count(*) = 1
   from public.stock_items
   where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and batch_number = 'LOT-A'
     and expiry_date is null),
  'same NULL-expiry identity at one location is merged'
);

select is(
  (select quantity from public.stock_items
   where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and batch_number = 'LOT-A'
     and expiry_date is null),
  15.000::numeric,
  'merged receipt quantity is correct'
);

select is(
  public.add_stock(
    (select workspace_id from lagerapp_test_context),
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'LOT-A',
    null::date,
    5,
    '10000000-0000-4000-8000-000000000002'
  ),
  (select receipt_b from lagerapp_test_context),
  'repeating the same receipt request returns the original movement'
);

select is(
  (select quantity from public.stock_items
   where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and batch_number = 'LOT-A'
     and expiry_date is null),
  15.000::numeric,
  'receipt retry does not increase stock twice'
);

-- A concrete expiry date is a different identity from NULL.
select lives_ok(
  $$select public.add_stock(
      (select workspace_id from lagerapp_test_context),
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'LOT-A',
      date '2027-01-01',
      1,
      '10000000-0000-4000-8000-000000000003'
    )$$,
  'same batch with a concrete expiry date is a separate stock identity'
);

-- Seed the destination with the same identity; transfer must merge into it.
select lives_ok(
  $$select public.add_stock(
      (select workspace_id from lagerapp_test_context),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'LOT-A',
      null::date,
      2,
      '10000000-0000-4000-8000-000000000004'
    )$$,
  'destination stock can be pre-seeded'
);

update lagerapp_test_context
set transfer_id = public.transfer_stock(
  workspace_id,
  (select id from public.stock_items
   where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and batch_number = 'LOT-A'
     and expiry_date is null),
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  4,
  '10000000-0000-4000-8000-000000000005'
);

select is(
  (select quantity from public.stock_items
   where location_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
     and batch_number = 'LOT-A'
     and expiry_date is null),
  6.000::numeric,
  'transfer merges into the matching destination stock item'
);

select is(
  (select quantity from public.stock_items
   where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and batch_number = 'LOT-A'
     and expiry_date is null),
  11.000::numeric,
  'transfer reduces the source quantity'
);

select is(
  public.transfer_stock(
    (select workspace_id from lagerapp_test_context),
    (select id from public.stock_items
     where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
       and batch_number = 'LOT-A'
       and expiry_date is null),
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    4,
    '10000000-0000-4000-8000-000000000005'
  ),
  (select transfer_id from lagerapp_test_context),
  'repeating the same transfer returns the original movement'
);

select is(
  (select count(*) from public.stock_movements),
  5::bigint,
  'receipts and transfer are each recorded exactly once'
);
-- Partial removal reduces the existing stock item and is idempotent.
select lives_ok(
  $$select public.add_stock(
      (select workspace_id from lagerapp_test_context),
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'REMOVE-PARTIAL',
      null::date,
      5,
      '10000000-0000-4000-8000-000000000009'
    )$$,
  'stock for partial removal can be received'
);

update lagerapp_test_context
set partial_stock_id = (
  select id from public.stock_items
  where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and batch_number = 'REMOVE-PARTIAL'
    and expiry_date is null
);

update lagerapp_test_context
set partial_removal_id = public.remove_stock(
  workspace_id,
  partial_stock_id,
  2,
  '10000000-0000-4000-8000-000000000010',
  'Partial consumption'
);

select is(
  (select quantity from public.stock_items
   where id = (select partial_stock_id from lagerapp_test_context)),
  3.000::numeric,
  'partial removal decreases the quantity without deleting the item'
);

select is(
  public.remove_stock(
    (select workspace_id from lagerapp_test_context),
    (select partial_stock_id from lagerapp_test_context),
    2,
    '10000000-0000-4000-8000-000000000010',
    'Partial consumption'
  ),
  (select partial_removal_id from lagerapp_test_context),
  'repeating a partial removal returns the original movement'
);

select is(
  (select quantity from public.stock_items
   where id = (select partial_stock_id from lagerapp_test_context)),
  3.000::numeric,
  'partial removal retry does not deduct twice'
);
select ok(
  exists (
    select 1 from public.stock_movements
    where id = (select partial_removal_id from lagerapp_test_context)
      and movement_type = 'removal'
      and source_stock_item_id = (select partial_stock_id from lagerapp_test_context)
      and from_location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and to_location_id is null
      and quantity = 2.000
  ),
  'partial removal is recorded as an auditable movement'
);


-- Full removal deletes the stock row, but preserves an immutable snapshot.
select lives_ok(
  $$select public.add_stock(
      (select workspace_id from lagerapp_test_context),
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'REMOVE-FULL',
      null::date,
      3,
      '10000000-0000-4000-8000-000000000011'
    )$$,
  'stock for full removal can be received'
);

update lagerapp_test_context
set full_stock_id = (
  select id from public.stock_items
  where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and batch_number = 'REMOVE-FULL'
    and expiry_date is null
);

update lagerapp_test_context
set full_removal_id = public.remove_stock(
  workspace_id,
  full_stock_id,
  3,
  '10000000-0000-4000-8000-000000000012',
  'Full consumption'
);

select ok(
  not exists (
    select 1 from public.stock_items
    where id = (select full_stock_id from lagerapp_test_context)
  ),
  'full removal deletes the stock item'
);

select ok(
  exists (
    select 1 from public.stock_movements
    where id = (select full_removal_id from lagerapp_test_context)
      and movement_type = 'removal'
      and source_stock_item_id = (select full_stock_id from lagerapp_test_context)
      and from_location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and to_location_id is null
      and quantity = 3.000
  ),
  'full removal leaves a movement snapshot after deleting the stock row'
);

select is(
  public.remove_stock(
    (select workspace_id from lagerapp_test_context),
    (select full_stock_id from lagerapp_test_context),
    3,
    '10000000-0000-4000-8000-000000000012',
    'Full consumption'
  ),
  (select full_removal_id from lagerapp_test_context),
  'full removal retry succeeds even though the source stock item was deleted'
);

select is(
  (select count(*) from public.stock_movements
   where idempotency_key = '10000000-0000-4000-8000-000000000012'),
  1::bigint,
  'full removal retry does not create a duplicate movement'
);

select throws_ok(
  $$select public.remove_stock(
      (select workspace_id from lagerapp_test_context),
      (select partial_stock_id from lagerapp_test_context),
      4,
      '10000000-0000-4000-8000-000000000013'
    )$$,
  '22003',
  'Insufficient stock',
  'removal cannot exceed the available quantity'
);

select is(
  (select quantity from public.stock_items
   where id = (select partial_stock_id from lagerapp_test_context)),
  3.000::numeric,
  'failed removal leaves the remaining quantity unchanged'
);

select is(
  (select count(*) from public.stock_movements),
  9::bigint,
  'all successful stock operations are logged once; failed removal adds no movement'
);
select throws_ok(
  $$select public.add_stock(
      (select workspace_id from lagerapp_test_context),
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'LOT-NAN',
      null::date,
      'NaN'::numeric,
      '10000000-0000-4000-8000-000000000015'
    )$$,
  '22023',
  'Quantity must be positive with at most 3 decimal places',
  'stock intake rejects NaN quantities'
);

select throws_ok(
  $$select public.remove_stock(
      (select workspace_id from lagerapp_test_context),
      (select partial_stock_id from lagerapp_test_context),
      'NaN'::numeric,
      '10000000-0000-4000-8000-000000000016'
    )$$,
  '22023',
  'Quantity must be positive with at most 3 decimal places',
  'stock removal rejects NaN quantities'
);

select throws_ok(
  $$select public.transfer_stock(
      (select workspace_id from lagerapp_test_context),
      (select id from public.stock_items
       where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
         and batch_number = 'LOT-A'
         and expiry_date is null),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      'NaN'::numeric,
      '10000000-0000-4000-8000-000000000017'
    )$$,
  '22023',
  'Quantity must be positive with at most 3 decimal places',
  'stock transfer rejects NaN quantities'
);



select throws_ok(
  $$select public.transfer_stock(
      (select workspace_id from lagerapp_test_context),
      (select id from public.stock_items
       where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
         and batch_number = 'LOT-A'
         and expiry_date is null),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      999,
      '10000000-0000-4000-8000-000000000006'
    )$$,
  '22003',
  'Insufficient stock',
  'insufficient stock is rejected'
);

select is(
  (select count(*) from public.stock_movements),
  9::bigint,
  'failed transfer leaves no partial movement record'
);

select is(
  (select quantity from public.stock_items
   where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and batch_number = 'LOT-A'
     and expiry_date is null),
  11.000::numeric,
  'failed transfer leaves the source quantity unchanged'
);

select throws_ok(
  $$select public.add_stock(
      (select workspace_id from lagerapp_test_context),
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'LOT-A',
      null::date,
      6,
      '10000000-0000-4000-8000-000000000002'
    )$$,
  '22023',
  'Idempotency key was already used with a different stock request',
  'reusing a key with a different payload is rejected'
);

select throws_ok(
  $$insert into public.stock_items(
      workspace_id, location_id, product_id, batch_number, quantity
    )
    values (
      (select workspace_id from lagerapp_test_context),
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'DIRECT',
      1
    )$$,
  '42501',
  'permission denied for table stock_items',
  'clients cannot insert stock rows directly'
);

select throws_ok(
  $$update public.stock_items set quantity = 999
    where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  '42501',
  'permission denied for table stock_items',
  'clients cannot update stock quantities directly'
);

select throws_ok(
  $$insert into public.stock_movements(
      workspace_id, movement_type, product_id, batch_number,
      to_location_id, quantity, unit, actor_user_id, idempotency_key
    )
    values (
      (select workspace_id from lagerapp_test_context),
      'receipt',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'FORGED',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      1,
      'piece',
      auth.uid(),
      '10000000-0000-4000-8000-000000000007'
    )$$,
  '42501',
  'permission denied for table stock_movements',
  'clients cannot forge movement history'
);

select throws_ok(
  $$update public.stock_movements set note = 'tampered'$$,
  '42501',
  'permission denied for table stock_movements',
  'clients cannot modify movement history'
);

-- Switch to a valid authenticated user who is not a member of this workspace.
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';

select is(
  (select count(*) from public.stock_items),
  0::bigint,
  'non-member cannot read stock items from another workspace'
);

select is(
  (select count(*) from public.stock_movements),
  0::bigint,
  'non-member cannot read movement history from another workspace'
);

select is(
  (select count(*) from public.workspaces),
  0::bigint,
  'non-member cannot read another workspace'
);

select is(
  (select count(*) from public.workspace_members),
  0::bigint,
  'non-member cannot read another workspace membership list'
);

select throws_ok(
  $$select public.transfer_stock(
      (select workspace_id from lagerapp_test_context),
      (select id from public.stock_items
       where location_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
       limit 1),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      1,
      '10000000-0000-4000-8000-000000000008'
    )$$,
  '42501',
  'Workspace access denied',
  'non-member cannot transfer stock in another workspace'
);
select throws_ok(
  $$select public.remove_stock(
      (select workspace_id from lagerapp_test_context),
      (select partial_stock_id from lagerapp_test_context),
      1,
      '10000000-0000-4000-8000-000000000014'
    )$$,
  '42501',
  'Workspace access denied',
  'non-member cannot remove stock from another workspace'
);

select throws_ok(
  $$insert into public.locations(workspace_id, name)
    values ((select workspace_id from lagerapp_test_context), 'Foreign location')$$,
  '42501',
  'new row violates row-level security policy for table "locations"',
  'non-member cannot create locations in another workspace'
);

select * from finish();
rollback;
