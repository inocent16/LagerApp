import { createSignal, For, onSettled, Show } from "solid-js";
import { createLocation, listLocations, setLocationActive, updateLocation, type Location } from "./service";
import { supabase } from "../../lib/supabase/client";

interface LocationsPanelProps {
  workspaceId: string;
}

export function LocationsPanel(props: LocationsPanelProps) {
  const [locations, setLocations] = createSignal<Location[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [showInactive, setShowInactive] = createSignal(false);
  const [editingId, setEditingId] = createSignal<string | null>(null);

  const load = async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      setLocations(await listLocations(supabase, props.workspaceId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Standorte konnten nicht geladen werden.");
    } finally {
      setLoading(false);
    }
  };

  onSettled(() => {
    void load();
  });

  const submit = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    if (!supabase) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const code = String(data.get("code") ?? "").trim() || null;

    if (!name) {
      setError("Bitte gib einen Standortnamen ein.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (editingId()) {
        await updateLocation(supabase, props.workspaceId, editingId()!, { name, code });
      } else {
        await createLocation(supabase, props.workspaceId, { name, code });
      }
      setEditingId(null);
      form.reset();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Standort konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  };

  const beginEdit = (location: Location) => {
    setEditingId(location.id);
    const form = document.getElementById("location-form") as HTMLFormElement | null;
    if (!form) return;
    (form.elements.namedItem("name") as HTMLInputElement).value = location.name;
    (form.elements.namedItem("code") as HTMLInputElement).value = location.code ?? "";
    form.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const toggleActive = async (location: Location) => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      await setLocationActive(supabase, props.workspaceId, location.id, !location.is_active);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Status konnte nicht geändert werden.");
    } finally {
      setBusy(false);
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    (document.getElementById("location-form") as HTMLFormElement | null)?.reset();
  };

  const visibleLocations = () => locations().filter((location) => showInactive() || location.is_active);

  return (
    <section class="locations-section">
      <div class="section-heading">
        <div>
          <p class="eyebrow">LAGERSTRUKTUR</p>
          <h2>Standorte</h2>
          <p class="section-description">Verwalte Lager, Räume und andere Lagerorte.</p>
        </div>
        <span class="count-pill">{locations().filter((location) => location.is_active).length} aktiv</span>
      </div>

      <Show when={error()}>
        <p class="feedback feedback-error" role="alert">{error()}</p>
      </Show>

      <Show when={loading()}>
        <p class="loading-message">Standorte werden geladen …</p>
      </Show>

      <Show when={!loading() && visibleLocations().length === 0}>
        <div class="empty-state">
          <strong>Noch keine Standorte</strong>
          <p>Lege deinen ersten Lagerort an, zum Beispiel „Hauptlager“.</p>
        </div>
      </Show>

      <div class="location-list">
        <For each={visibleLocations()}>
          {(location) => (
            <article class="location-card">
              <span class="location-symbol" aria-hidden="true">⌂</span>
              <div class="location-copy">
                <strong>{location.name}</strong>
                <small>{location.code ? `Code: ${location.code}` : "Kein Standortcode"}
                  {!location.is_active ? " · Inaktiv" : ""}
                </small>
              </div>
              <div class="location-actions">
                <button class="icon-button" type="button" aria-label={`${location.name} bearbeiten`} disabled={busy()} onClick={() => beginEdit(location)}>Bearbeiten</button>
                <button class="icon-button" type="button" disabled={busy()} onClick={() => void toggleActive(location)}>
                  {location.is_active ? "Deaktivieren" : "Aktivieren"}
                </button>
              </div>
            </article>
          )}
        </For>
      </div>

      <label class="inactive-toggle">
        <input type="checkbox" checked={showInactive()} onChange={(event) => setShowInactive(event.currentTarget.checked)} />
        Inaktive Standorte anzeigen
      </label>

      <form id="location-form" class="location-form" onSubmit={submit}>
        <h3>{editingId() ? "Standort bearbeiten" : "Standort hinzufügen"}</h3>
        <label class="field">
          <span>Name</span>
          <input name="name" type="text" placeholder="z. B. Hauptlager" minlength="1" maxlength="120" required disabled={busy()} />
        </label>
        <label class="field">
          <span>Standortcode (optional)</span>
          <input name="code" type="text" placeholder="z. B. LAGER-01" maxlength="40" disabled={busy()} />
        </label>
        <button class="primary-button" type="submit" disabled={busy()}>
          {busy() ? "Speichert …" : editingId() ? "Änderungen speichern" : "Standort erstellen"}
        </button>
        <Show when={editingId()}>
          <button class="secondary-button" type="button" disabled={busy()} onClick={cancelEdit}>Abbrechen</button>
        </Show>
      </form>
    </section>
  );
}
