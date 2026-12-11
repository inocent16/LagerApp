import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "../../lib/supabase/database.types";

export type Location = Pick<
  Tables<"locations">,
  "id" | "workspace_id" | "name" | "code" | "is_active" | "created_at" | "updated_at"
>;

export interface LocationInput {
  name: string;
  code: string | null;
}

export async function listLocations(
  client: SupabaseClient<Database>,
  workspaceId: string,
): Promise<Location[]> {
  const { data, error } = await client
    .from("locations")
    .select("id, workspace_id, name, code, is_active, created_at, updated_at")
    .eq("workspace_id", workspaceId)
    .order("name", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function createLocation(
  client: SupabaseClient<Database>,
  workspaceId: string,
  input: LocationInput,
): Promise<Location> {
  const { data, error } = await client
    .from("locations")
    .insert({
      workspace_id: workspaceId,
      name: input.name.trim(),
      code: input.code?.trim() || null,
    })
    .select("id, workspace_id, name, code, is_active, created_at, updated_at")
    .single();

  if (error) throw error;
  return data;
}

export async function updateLocation(
  client: SupabaseClient<Database>,
  workspaceId: string,
  locationId: string,
  input: LocationInput,
): Promise<Location> {
  const { data, error } = await client
    .from("locations")
    .update({
      name: input.name.trim(),
      code: input.code?.trim() || null,
    })
    .eq("workspace_id", workspaceId)
    .eq("id", locationId)
    .select("id, workspace_id, name, code, is_active, created_at, updated_at")
    .single();

  if (error) throw error;
  return data;
}

export async function setLocationActive(
  client: SupabaseClient<Database>,
  workspaceId: string,
  locationId: string,
  isActive: boolean,
): Promise<Location> {
  const { data, error } = await client
    .from("locations")
    .update({ is_active: isActive })
    .eq("workspace_id", workspaceId)
    .eq("id", locationId)
    .select("id, workspace_id, name, code, is_active, created_at, updated_at")
    .single();

  if (error) throw error;
  return data;
}
