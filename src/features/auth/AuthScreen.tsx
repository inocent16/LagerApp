import { Show } from "solid-js";

export type AuthMode = "sign-in" | "sign-up";

interface AuthScreenProps {
  mode: AuthMode;
  busy: boolean;
  error: string | null;
  notice: string | null;
  onSubmit: (email: string, password: string, passwordConfirmation: string) => Promise<void>;
  onModeChange: (mode: AuthMode) => void;
}

export function AuthScreen(props: AuthScreenProps) {
  const handleSubmit = (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    const passwordConfirmation = String(formData.get("password-confirmation") ?? "");

    void props.onSubmit(email, password, passwordConfirmation);
  };

  return (
    <main class="app-shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">L</span>
          <span>LagerApp</span>
        </div>
        <span class="topbar-label">MOBILE INVENTORY</span>
      </header>

      <section class="auth-panel">
        <p class="eyebrow">{props.mode === "sign-in" ? "SCHÖN, DASS DU DA BIST" : "DEIN LAGER. DEIN ÜBERBLICK."}</p>
        <h1>
          {props.mode === "sign-in" ? "Willkommen zurück." : "LagerApp starten."}
        </h1>
        <p class="intro">
          {props.mode === "sign-in"
            ? "Melde dich an, um auf deine Workspaces und Bestände zuzugreifen."
            : "Erstelle dein Konto. Deinen ersten Workspace richtest du direkt danach ein."}
        </p>

        <Show when={props.error}>
          <p class="feedback feedback-error" role="alert">{props.error}</p>
        </Show>
        <Show when={props.notice}>
          <p class="feedback feedback-success" role="status">{props.notice}</p>
        </Show>

        <form class="auth-form" onSubmit={handleSubmit}>
          <label class="field">
            <span>E-Mail-Adresse</span>
            <input
              type="email"
              name="email"
              placeholder="name@beispiel.de"
              autocomplete="email"
              inputmode="email"
              maxlength="254"
              required
              disabled={props.busy}
            />
          </label>

          <label class="field">
            <span>Passwort</span>
            <input
              type="password"
              name="password"
              placeholder="Mindestens 8 Zeichen"
              autocomplete={props.mode === "sign-in" ? "current-password" : "new-password"}
              minlength="8"
              required
              disabled={props.busy}
            />
          </label>

          <Show when={props.mode === "sign-up"}>
            <label class="field">
              <span>Passwort wiederholen</span>
              <input
                type="password"
                name="password-confirmation"
                placeholder="Passwort erneut eingeben"
                autocomplete="new-password"
                minlength="8"
                required
                disabled={props.busy}
              />
            </label>
          </Show>

          <button class="primary-button" type="submit" disabled={props.busy}>
            {props.busy
              ? "Einen Moment …"
              : props.mode === "sign-in"
                ? "Anmelden"
                : "Konto erstellen"}
          </button>
        </form>

        <div class="auth-switch">
          <Show
            when={props.mode === "sign-in"}
            fallback={
              <>
                Du hast bereits ein Konto?{" "}
                <button type="button" class="text-button" onClick={() => props.onModeChange("sign-in")}>
                  Jetzt anmelden
                </button>
              </>
            }
          >
            Noch kein Konto?{" "}
            <button type="button" class="text-button" onClick={() => props.onModeChange("sign-up")}>
              Jetzt registrieren
            </button>
          </Show>
        </div>
      </section>

      <footer class="app-footer">LagerApp · Sichere Anmeldung über Supabase</footer>
    </main>
  );
}
