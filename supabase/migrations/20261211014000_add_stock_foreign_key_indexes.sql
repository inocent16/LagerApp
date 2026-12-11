-- Support foreign-key checks and workspace-scoped queries on stock records.
-- These indexes were initially created manually in production.
-- IF NOT EXISTS keeps this migration safe for that already-updated database
-- and ensures the indexes are created in fresh/local environments.

CREATE INDEX IF NOT EXISTS stock_items_workspace_product_idx
  ON public.stock_items (workspace_id, product_id);

CREATE INDEX IF NOT EXISTS stock_movements_workspace_product_idx
  ON public.stock_movements (workspace_id, product_id);

CREATE INDEX IF NOT EXISTS stock_movements_workspace_from_location_idx
  ON public.stock_movements (workspace_id, from_location_id);

CREATE INDEX IF NOT EXISTS stock_movements_workspace_to_location_idx
  ON public.stock_movements (workspace_id, to_location_id);
