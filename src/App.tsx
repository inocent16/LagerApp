import { createSignal, onSettled, Show } from "solid-js";
import type { Session } from "@supabase/supabase-js";
import { AuthScreen, type AuthMode } from "./features/auth/AuthScreen";
import { WorkspaceScreen } from "./features/workspaces/WorkspaceScreen";
import {
  listWorkspaceMemberships,
  type WorkspaceSummary,
} from "./features/workspaces/service";
import { isSupabaseConfigured, supabase, supabaseConfigError } from "./lib/supabase/client";

export default function App() {
  const client = supabase;
  const [session, setSession] = createSignal<Session | null>(null);
  const [authReady, setAuthReady] = createSignal(false);
  const [authMode, setAuthMode] = createSignal<AuthMode>("sign-in");
  const [authBusy, setAuthBusy] = createSignal(false);
  const [authError, setAuthError] = createSignal<string | null>(null);
  const [authNotice, setAuthNotice] = createSignal<string | null>(null);

  const [workspaces, setWorkspaces] = createSignal<WorkspaceSummary[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = createSignal<string | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = createSignal(false);
  const [workspaceBusy, setWorkspaceBusy] = createSignal(false);
  const [workspaceError, setWorkspaceError] = createSignal<string | null>(null);

  let workspaceLoadSequence = 0;

  const loadWorkspaces = async (userId: string): Promise<boolean> => {
    if (!client) return false;

    const sequence = ++workspaceLoadSequence;
    setWorkspaceLoading(true);
    setWorkspaceError(null);

    try {
      const memberships = await listWorkspaceMemberships(client, userId);
      if (sequence !== workspaceLoadSequence) return false;

      setWorkspaces(memberships);
      const currentSelection = selectedWorkspaceId();
      const selectionStillValid = memberships.some((workspace) => workspace.id === currentSelection);

      if (!selectionStillValid) {
        setSelectedWorkspaceId(memberships.length === 1 ? memberships[0].id : null);
      }

      return true;
    } catch (error) {
      if (sequence === workspaceLoadSequence) {
        setWorkspaceError(
          error instanceof Error
            ? error.message
            : "Die Workspaces konnten nicht geladen werden.",
        );
      }
      return false;
    } finally {
      if (sequence === workspaceLoadSequence) setWorkspaceLoading(false);
    }
  };

  // Solid 2 lifecycle: onSettled replaces the old onMount/onCleanup pair.
  // Supabase auth callbacks stay synchronous; data loading starts in a microtask.
  onSettled(() => {
    if (!client) {
      setAuthReady(true);
      return;
    }

    let disposed = false;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);

      if (!nextSession) {
        workspaceLoadSequence += 1;
        setWorkspaces([]);
        setSelectedWorkspaceId(null);
        setWorkspaceLoading(false);
        setWorkspaceError(null);
        return;
      }

      if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "USER_UPDATED") {
        const userId = nextSession.user.id;
        queueMicrotask(() => {
          if (!disposed) void loadWorkspaces(userId);
        });
      }
    });

    return () => {
      disposed = true;
      workspaceLoadSequence += 1;
      subscription.unsubscribe();
    };
  });

  const handleAuthSubmit = async (
    email: string,
    password: string,
    passwordConfirmation: string,
  ) => {
    if (!client) return;

    setAuthBusy(true);
    setAuthError(null);
    setAuthNotice(null);

    try {
      const normalizedEmail = email.trim().toLowerCase();

      if (authMode() === "sign-up") {
        if (password !== passwordConfirmation) {
          setAuthError("Die beiden Passwörter stimmen nicht überein.");
          return;
        }

        const { data, error } = await client.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });

        if (error) throw error;

        if (!data.session) {
          setAuthNotice(
            "Dein Konto wurde angelegt. Bitte bestätige deine E-Mail-Adresse über den Link in deinem Postfach.",
          );
        }
      } else {
        const { error } = await client.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (error) throw error;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const isNetworkFailure =
        error instanceof TypeError && /fetch/i.test(message)
        || /failed to fetch|networkerror|load failed/i.test(message);

      setAuthError(
        isNetworkFailure
          ? "Supabase ist vom Browser aus nicht erreichbar. Prüfe die Werte in .env (Projekt-URL und Publishable Key), starte npm run dev danach neu und versuche es erneut. Falls es weiter fehlschlägt, prüfe Browser-Erweiterungen/Firewall und die Browser-Konsole auf CORS- oder Netzwerkfehler."
          : message || "Die Anmeldung ist fehlgeschlagen. Bitte versuche es erneut.",
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateWorkspace = async (name: string): Promise<boolean> => {
    if (!client) return false;

    const userId = session()?.user.id;
    if (!userId) {
      setWorkspaceError("Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.");
      return false;
    }

    setWorkspaceBusy(true);
    setWorkspaceError(null);

    try {
      const { data: workspaceId, error } = await client.rpc("create_workspace", {
        p_name: name.trim(),
      });

      if (error) throw error;
      if (!workspaceId) throw new Error("Supabase hat keine Workspace-ID zurückgegeben.");

      const refreshed = await loadWorkspaces(userId);
      if (!refreshed) return false;

      setSelectedWorkspaceId(workspaceId);
      return true;
    } catch (error) {
      setWorkspaceError(
        error instanceof Error
          ? error.message
          : "Der Workspace konnte nicht erstellt werden.",
      );
      return false;
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!client) return;

    setWorkspaceError(null);
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) setWorkspaceError(error.message);
  };

  const handleAuthModeChange = (mode: AuthMode) => {
    setAuthMode(mode);
    setAuthError(null);
    setAuthNotice(null);
  };

  const activeWorkspace = () =>
    workspaces().find((workspace) => workspace.id === selectedWorkspaceId()) ?? null;

  return (
    <Show
      when={isSupabaseConfigured && client}
      fallback={
        <main class="app-shell">
          <header class="topbar">
            <div class="brand">
              <span class="brand-mark" aria-hidden="true">L</span>
              <span>LagerApp</span>
            </div>
            <span class="topbar-label">KONFIGURATION</span>
          </header>
          <section class="auth-panel">
            <p class="eyebrow">FAST STARTKLAR</p>
            <h1>Supabase verbinden.</h1>
            <p class="feedback feedback-error" role="alert">
              {supabaseConfigError ?? "Die Supabase-Konfiguration ist unvollständig."}
            </p>
            <p class="intro">
              Die Standardverbindung zum Supabase-Projekt LagerApp ist bereits
              hinterlegt. Eine <code>.env</code>-Datei ist für den normalen Start
              nicht erforderlich. Entferne veraltete oder unvollständige
              <code> VITE_SUPABASE_*</code>-Einträge aus deiner <code>.env</code>-Datei,
              oder trage beide Werte vollständig ein:
            </p>
            <pre class="config-example"><code>{`VITE_SUPABASE_URL=https://aknjbehvsmpxhlxrpkvm.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_y93WxYx-D57dVfjx46e3pQ_-lG66ttE`}</code></pre>
            <p class="section-description">
              Nach Änderungen an <code>.env</code> den Entwicklungsserver neu starten.
              Verwende niemals einen Secret- oder Service-Role-Key im Frontend.
            </p>
          </section>
        </main>
      }
    >
      <Show
        when={authReady()}
        fallback={
          <main class="app-shell">
            <header class="topbar">
              <div class="brand"><span class="brand-mark" aria-hidden="true">L</span><span>LagerApp</span></div>
            </header>
            <p class="loading-message">Sitzung wird geprüft …</p>
          </main>
        }
      >
        <Show
          when={session()}
          fallback={
            <AuthScreen
              mode={authMode()}
              busy={authBusy()}
              error={authError()}
              notice={authNotice()}
              onSubmit={handleAuthSubmit}
              onModeChange={handleAuthModeChange}
            />
          }
        >
          <WorkspaceScreen
            userEmail={session()?.user.email ?? ""}
            workspaces={workspaces()}
            selectedWorkspace={activeWorkspace()}
            loading={workspaceLoading()}
            busy={workspaceBusy()}
            error={workspaceError()}
            onCreate={handleCreateWorkspace}
            onSelect={(id) => {
              setWorkspaceError(null);
              setSelectedWorkspaceId(id);
            }}
            onSwitch={() => setSelectedWorkspaceId(null)}
            onSignOut={handleSignOut}
          />
        </Show>
      </Show>
    </Show>
  );
}
