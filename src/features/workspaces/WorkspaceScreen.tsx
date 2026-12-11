import { For, Show } from "solid-js";
import type { WorkspaceSummary } from "./service";

interface WorkspaceScreenProps {
  userEmail: string;
  workspaces: WorkspaceSummary[];
  selectedWorkspace: WorkspaceSummary | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  onCreate: (name: string) => Promise<boolean>;
  onSelect: (id: string) => void;
  onSwitch: () => void;
  onSignOut: () => void;
}

export function WorkspaceScreen(props: WorkspaceScreenProps) {
  const handleCreate = (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get("workspace-name") ?? "").trim();

    void props.onCreate(name).then((success) => {
      if (success) form.reset();
    });
  };

  return (
    <main class="app-shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">L</span>
          <span>LagerApp</span>
        </div>
        <button class="quiet-button" type="button" onClick={props.onSignOut}>
          Abmelden
        </button>
      </header>

      <Show
        when={props.selectedWorkspace}
        fallback={
          <section class="workspace-panel">
            <p class="eyebrow">DEIN ARBEITSBEREICH</p>
            <h1>Workspace auswählen.</h1>
            <p class="intro">
              Hallo{props.userEmail ? `, ${props.userEmail}` : ""}! Wähle einen bestehenden
              Workspace oder richte einen neuen ein.
            </p>

            <Show when={props.error}>
              <p class="feedback feedback-error" role="alert">{props.error}</p>
            </Show>

            <Show when={props.loading}>
              <p class="loading-message">Workspaces werden geladen …</p>
            </Show>

            <Show when={!props.loading && props.workspaces.length > 0}>
              <div class="workspace-list">
                <h2>Deine Workspaces</h2>
                <For each={props.workspaces}>
                  {(workspace) => (
                    <button
                      class="workspace-card"
                      type="button"
                      onClick={() => props.onSelect(workspace.id)}
                    >
                      <span class="workspace-avatar" aria-hidden="true">
                        {workspace.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span class="workspace-card-copy">
                        <strong>{workspace.name}</strong>
                        <small>{workspace.role === "owner" ? "Inhaber" : workspace.role === "admin" ? "Administrator" : "Mitglied"}</small>
                      </span>
                      <span class="workspace-arrow" aria-hidden="true">›</span>
                    </button>
                  )}
                </For>
              </div>
            </Show>

            <form class="create-workspace-form" onSubmit={handleCreate}>
              <h2>Neuen Workspace erstellen</h2>
              <label class="field">
                <span>Name des Arbeitsbereichs</span>
                <input
                  type="text"
                  name="workspace-name"
                  placeholder="z. B. Zentrallager"
                  minlength="1"
                  maxlength="120"
                  required
                  disabled={props.busy || props.loading}
                />
              </label>
              <button class="primary-button" type="submit" disabled={props.busy || props.loading}>
                {props.busy ? "Wird erstellt …" : "Workspace erstellen"}
              </button>
            </form>
          </section>
        }
      >
        <section class="workspace-home">
          <p class="eyebrow">WORKSPACE BEREIT</p>
          <h1>{props.selectedWorkspace?.name}</h1>
          <p class="intro">
            Dein Arbeitsbereich ist eingerichtet. Als Nächstes verbinden wir hier
            die Standort- und Produktverwaltung.
          </p>

          <div class="workspace-meta">
            <span>Angemeldet als</span>
            <strong>{props.userEmail}</strong>
            <span>Deine Rolle</span>
            <strong>
              {props.selectedWorkspace?.role === "owner"
                ? "Inhaber"
                : props.selectedWorkspace?.role === "admin"
                  ? "Administrator"
                  : "Mitglied"}
            </strong>
          </div>

          <div class="module-preview">
            <div><span>01</span><strong>Standorte</strong><small>Kommt als Nächstes</small></div>
            <div><span>02</span><strong>Produkte</strong><small>Kommt als Nächstes</small></div>
            <div><span>03</span><strong>Bestand & Chargen</strong><small>Kommt danach</small></div>
          </div>

          <Show when={props.error}>
            <p class="feedback feedback-error" role="alert">{props.error}</p>
          </Show>
          <Show when={props.workspaces.length > 1}>
            <button class="secondary-button" type="button" onClick={props.onSwitch}>
              Workspace wechseln
            </button>
          </Show>
        </section>
      </Show>

      <footer class="app-footer">LagerApp · Mobile first · Supabase</footer>
    </main>
  );
}
