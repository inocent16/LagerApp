import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../lib/supabase/database.types";

export interface WorkspaceSummary {
  id: string;
  name: string;
  created_at: string;
  role: string;
}

/**
 * Load only workspaces for which the signed-in user has a membership.
 * Row-level security remains the authority; the user_id filter is not an
 * authorization boundary by itself.
 */
export async function listWorkspaceMemberships(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<WorkspaceSummary[]> {
  const { data: memberships, error: membershipError } = await client
    .from("workspace_members")
    .select("workspace_id, role")
    .eq("user_id", userId);

  if (membershipError) throw membershipError;
  if (!memberships?.length) return [];

  const workspaceIds = memberships.map((membership) => membership.workspace_id);
  const roleByWorkspace = new Map(
    memberships.map((membership) => [membership.workspace_id, membership.role]),
  );

  const { data: workspaceRows, error: workspaceError } = await client
    .from("workspaces")
    .select("id, name, created_at")
    .in("id", workspaceIds)
    .order("created_at", { ascending: true });

  if (workspaceError) throw workspaceError;

  return (workspaceRows ?? []).map((workspace) => ({
    ...workspace,
    role: roleByWorkspace.get(workspace.id) ?? "member",
  }));
}
