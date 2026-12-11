import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readKey(jsonEnvName: string, legacyEnvName: string): string {
  const value = Deno.env.get(jsonEnvName);
  if (value) {
    try {
      const parsed = JSON.parse(value) as Record<string, string>;
      if (parsed.default) return parsed.default;
      const first = Object.values(parsed).find((candidate) => typeof candidate === "string" && candidate.length > 0);
      if (first) return first;
    } catch {
      // The legacy environment variable below is used as a fallback.
    }
  }

  return Deno.env.get(legacyEnvName) ?? "";
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publishableKey = readKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const secretKey = readKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    const authorization = request.headers.get("Authorization");

    if (!supabaseUrl || !publishableKey || !secretKey) {
      console.error("Missing Supabase environment configuration for admin-console.");
      return json({ error: "Die serverseitige Benutzerverwaltung ist nicht vollständig konfiguriert." }, 503);
    }
    if (!authorization?.startsWith("Bearer ")) {
      return json({ error: "Anmeldung erforderlich." }, 401);
    }

    const token = authorization.slice("Bearer ".length);
    const userClient = createClient(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    const caller = authData.user;
    if (authError || !caller) return json({ error: "Sitzung ungültig oder abgelaufen." }, 401);

    // Only server-assigned app_metadata can grant platform-wide administration.
    // user_metadata is intentionally ignored because users can edit it themselves.
    if (caller.app_metadata?.lagerapp_admin !== true) {
      return json({ error: "Plattform-Administratorberechtigung erforderlich." }, 403);
    }

    const admin = createClient(supabaseUrl, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body.action !== "string") {
      return json({ error: "Ungültige Anfrage." }, 400);
    }

    switch (body.action) {
      case "create_workspace": {
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (name.length < 1 || name.length > 120) {
          return json({ error: "Bitte einen Workspace-Namen mit maximal 120 Zeichen eingeben." }, 400);
        }

        const { data: workspace, error: workspaceError } = await admin.from("workspaces")
          .insert({ name })
          .select("id, name, created_at")
          .single();
        if (workspaceError) throw workspaceError;

        const { error: membershipInsertError } = await admin.from("workspace_members")
          .insert({ workspace_id: workspace.id, user_id: caller.id, role: "owner" });
        if (membershipInsertError) {
          // Compensate for a failed membership insert so an orphan workspace is not left behind.
          const { error: cleanupError } = await admin.from("workspaces").delete().eq("id", workspace.id);
          if (cleanupError) console.error("Could not clean up unowned workspace:", cleanupError.message);
          throw membershipInsertError;
        }

        return json({ workspace });
      }

      case "list": {
        const users: Array<Record<string, unknown>> = [];
        const perPage = 1000;
        let page = 1;

        while (true) {
          const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
          if (error) throw error;

          const pageUsers = data.users ?? [];
          users.push(...pageUsers.map((authUser) => ({
            id: authUser.id,
            email: authUser.email ?? null,
            created_at: authUser.created_at,
            last_sign_in_at: authUser.last_sign_in_at ?? null,
            email_confirmed_at: authUser.email_confirmed_at ?? null,
            banned_until: authUser.banned_until ?? null,
            is_anonymous: authUser.is_anonymous ?? false,
            provider: authUser.app_metadata?.provider ?? null,
          })));

          if (pageUsers.length < perPage) break;
          page += 1;
          if (page > 1000) throw new Error("User pagination exceeded the safety limit.");
        }

        const [workspaceResult, memberResult] = await Promise.all([
          admin.from("workspaces").select("id, name, created_at").order("created_at", { ascending: false }),
          admin.from("workspace_members").select("workspace_id, user_id, role"),
        ]);
        if (workspaceResult.error) throw workspaceResult.error;
        if (memberResult.error) throw memberResult.error;

        users.sort((left, right) =>
          String(right.created_at ?? "").localeCompare(String(left.created_at ?? ""))
        );

        return json({
          users,
          workspaces: workspaceResult.data ?? [],
          memberships: memberResult.data ?? [],
        });
      }

      case "rename_workspace": {
        const workspaceId = body.workspace_id;
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (!isUuid(workspaceId) || name.length < 1 || name.length > 120) {
          return json({ error: "Bitte einen gültigen Workspace und Namen eingeben." }, 400);
        }
        const { data, error } = await admin.from("workspaces")
          .update({ name })
          .eq("id", workspaceId)
          .select("id, name, created_at")
          .single();
        if (error) throw error;
        return json({ workspace: data });
      }

      case "add_member": {
        const workspaceId = body.workspace_id;
        const userId = body.user_id;
        const role = body.role;
        if (!isUuid(workspaceId) || !isUuid(userId) || (role !== "admin" && role !== "member")) {
          return json({ error: "Workspace, Benutzer oder Rolle sind ungültig." }, 400);
        }
        const { data, error } = await admin.from("workspace_members")
          .insert({ workspace_id: workspaceId, user_id: userId, role })
          .select("workspace_id, user_id, role")
          .single();
        if (error) throw error;
        return json({ membership: data });
      }

      case "update_member_role": {
        const workspaceId = body.workspace_id;
        const userId = body.user_id;
        const role = body.role;
        if (!isUuid(workspaceId) || !isUuid(userId) || (role !== "admin" && role !== "member")) {
          return json({ error: "Workspace, Benutzer oder Rolle sind ungültig." }, 400);
        }
        if (userId === caller.id) return json({ error: "Die eigene Rolle kann hier nicht geändert werden." }, 403);

        const { data: target, error: targetError } = await admin.from("workspace_members")
          .select("role")
          .eq("workspace_id", workspaceId)
          .eq("user_id", userId)
          .maybeSingle();
        if (targetError) throw targetError;
        if (!target) return json({ error: "Workspace-Mitglied nicht gefunden." }, 404);
        if (target.role === "owner") return json({ error: "Die Inhaberrolle ist geschützt." }, 403);

        const { data, error } = await admin.from("workspace_members")
          .update({ role })
          .eq("workspace_id", workspaceId)
          .eq("user_id", userId)
          .select("workspace_id, user_id, role")
          .single();
        if (error) throw error;
        return json({ membership: data });
      }

      case "remove_member": {
        const workspaceId = body.workspace_id;
        const userId = body.user_id;
        if (!isUuid(workspaceId) || !isUuid(userId)) {
          return json({ error: "Workspace oder Benutzer sind ungültig." }, 400);
        }
        if (userId === caller.id) return json({ error: "Der eigene Zugriff kann hier nicht entfernt werden." }, 403);

        const { data: target, error: targetError } = await admin.from("workspace_members")
          .select("role")
          .eq("workspace_id", workspaceId)
          .eq("user_id", userId)
          .maybeSingle();
        if (targetError) throw targetError;
        if (!target) return json({ error: "Workspace-Mitglied nicht gefunden." }, 404);
        if (target.role === "owner") return json({ error: "Der Inhaberzugriff ist geschützt." }, 403);

        const { error } = await admin.from("workspace_members")
          .delete()
          .eq("workspace_id", workspaceId)
          .eq("user_id", userId);
        if (error) throw error;
        return json({ success: true });
      }

      case "ban_user":
      case "unban_user": {
        const userId = body.user_id;
        if (!isUuid(userId)) return json({ error: "Benutzer-ID ist ungültig." }, 400);
        if (userId === caller.id) return json({ error: "Das eigene Konto kann nicht gesperrt oder entsperrt werden." }, 403);

        if (body.action === "ban_user") {
          const { data: ownerMemberships, error: ownerError } = await admin.from("workspace_members")
            .select("workspace_id")
            .eq("user_id", userId)
            .eq("role", "owner")
            .limit(1);
          if (ownerError) throw ownerError;
          if (ownerMemberships?.length) {
            return json({ error: "Ein Workspace-Inhaber kann nicht über dieses Panel gesperrt werden." }, 403);
          }
        }

        const { data, error } = await admin.auth.admin.updateUserById(userId, {
          ban_duration: body.action === "ban_user" ? "876000h" : "none",
        });
        if (error) throw error;
        return json({
          user: {
            id: data.user.id,
            email: data.user.email ?? null,
            banned_until: data.user.banned_until ?? null,
          },
        });
      }

      default:
        return json({ error: "Unbekannte Admin-Aktion." }, 400);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unbekannter Fehler";
    console.error("admin-console error:", message);
    return json({ error: message }, 500);
  }
});
