export type WorkspaceRole = "owner" | "admin" | "member";
export type Page = "overview" | "stock" | "locations" | "movements" | "administration";
export type MovementType = "receipt" | "transfer" | "removal";

export interface WorkspaceMembership {
  workspace_id: string;
  role: WorkspaceRole;
  workspaces: { name: string } | null;
}

export interface Location {
  id: string;
  workspace_id: string;
  name: string;
  code: string | null;
  is_active: boolean;
}

export interface Product {
  id: string;
  workspace_id: string;
  name: string;
  manufacturer: string | null;
  description: string | null;
  unit: string;
  is_active: boolean;
}

export interface StockItem {
  id: string;
  workspace_id: string;
  location_id: string;
  product_id: string;
  batch_number: string;
  expiry_date: string | null;
  quantity: number;
}

export interface StockMovement {
  id: string;
  workspace_id: string;
  movement_type: MovementType;
  product_id: string;
  source_stock_item_id: string | null;
  batch_number: string;
  expiry_date: string | null;
  from_location_id: string | null;
  to_location_id: string | null;
  quantity: number;
  unit: string;
  actor_user_id: string;
  note: string | null;
  created_at: string;
}