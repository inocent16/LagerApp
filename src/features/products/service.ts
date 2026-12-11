import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "../../lib/supabase/database.types";

export type Product = Pick<
  Tables<"products">,
  | "id"
  | "workspace_id"
  | "name"
  | "manufacturer"
  | "description"
  | "unit"
  | "is_active"
  | "created_at"
  | "updated_at"
>;

export interface ProductInput {
  name: string;
  manufacturer: string | null;
  description: string | null;
  unit: string;
}

const PRODUCT_FIELDS =
  "id, workspace_id, name, manufacturer, description, unit, is_active, created_at, updated_at";

function throwProductError(error: { message: string }): never {
  if (error.message.includes("Product unit cannot change while stock exists")) {
    throw new Error(
      "Die Einheit kann nicht geändert werden, solange Bestände für dieses Produkt existieren.",
    );
  }
  throw new Error(error.message);
}

export async function listProducts(
  client: SupabaseClient<Database>,
  workspaceId: string,
): Promise<Product[]> {
  const { data, error } = await client
    .from("products")
    .select(PRODUCT_FIELDS)
    .eq("workspace_id", workspaceId)
    .order("name", { ascending: true });

  if (error) throwProductError(error);
  return data ?? [];
}

export async function createProduct(
  client: SupabaseClient<Database>,
  workspaceId: string,
  input: ProductInput,
): Promise<Product> {
  const { data, error } = await client
    .from("products")
    .insert({
      workspace_id: workspaceId,
      name: input.name.trim(),
      manufacturer: input.manufacturer?.trim() || null,
      description: input.description?.trim() || null,
      unit: input.unit.trim() || "stk",
    })
    .select(PRODUCT_FIELDS)
    .single();

  if (error) throwProductError(error);
  return data;
}

export async function updateProduct(
  client: SupabaseClient<Database>,
  workspaceId: string,
  productId: string,
  input: ProductInput,
): Promise<Product> {
  const { data, error } = await client
    .from("products")
    .update({
      name: input.name.trim(),
      manufacturer: input.manufacturer?.trim() || null,
      description: input.description?.trim() || null,
      unit: input.unit.trim() || "stk",
    })
    .eq("workspace_id", workspaceId)
    .eq("id", productId)
    .select(PRODUCT_FIELDS)
    .single();

  if (error) throwProductError(error);
  return data;
}

export async function setProductActive(
  client: SupabaseClient<Database>,
  workspaceId: string,
  productId: string,
  isActive: boolean,
): Promise<Product> {
  const { data, error } = await client
    .from("products")
    .update({ is_active: isActive })
    .eq("workspace_id", workspaceId)
    .eq("id", productId)
    .select(PRODUCT_FIELDS)
    .single();

  if (error) throwProductError(error);
  return data;
}
