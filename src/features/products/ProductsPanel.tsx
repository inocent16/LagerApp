import { createSignal, For, onSettled, Show } from "solid-js";
import {
  createProduct,
  listProducts,
  setProductActive,
  updateProduct,
  type Product,
} from "./service";
import { supabase } from "../../lib/supabase/client";

interface ProductsPanelProps {
  workspaceId: string;
}

export function ProductsPanel(props: ProductsPanelProps) {
  const [products, setProducts] = createSignal<Product[]>([]);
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
      setProducts(await listProducts(supabase, props.workspaceId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Produkte konnten nicht geladen werden.");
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
    const manufacturer = String(data.get("manufacturer") ?? "").trim() || null;
    const unit = String(data.get("unit") ?? "").trim() || "stk";
    const description = String(data.get("description") ?? "").trim() || null;

    if (!name) {
      setError("Bitte gib einen Produktnamen ein.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const input = { name, manufacturer, description, unit };
      if (editingId()) {
        await updateProduct(supabase, props.workspaceId, editingId()!, input);
      } else {
        await createProduct(supabase, props.workspaceId, input);
      }
      setEditingId(null);
      form.reset();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Produkt konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  };

  const beginEdit = (product: Product) => {
    setEditingId(product.id);
    const form = document.getElementById("product-form") as HTMLFormElement | null;
    if (!form) return;
    (form.elements.namedItem("name") as HTMLInputElement).value = product.name;
    (form.elements.namedItem("manufacturer") as HTMLInputElement).value = product.manufacturer ?? "";
    (form.elements.namedItem("unit") as HTMLInputElement).value = product.unit;
    (form.elements.namedItem("description") as HTMLTextAreaElement).value = product.description ?? "";
    form.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const toggleActive = async (product: Product) => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      await setProductActive(supabase, props.workspaceId, product.id, !product.is_active);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Produktstatus konnte nicht geändert werden.");
    } finally {
      setBusy(false);
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    (document.getElementById("product-form") as HTMLFormElement | null)?.reset();
  };

  const visibleProducts = () =>
    products().filter((product) => showInactive() || product.is_active);

  return (
    <section class="products-section">
      <div class="section-heading">
        <div>
          <p class="eyebrow">PRODUKTSTAMM</p>
          <h2>Produkte</h2>
          <p class="section-description">Verwalte Artikel und ihre Grundeinheiten.</p>
        </div>
        <span class="count-pill">
          {products().filter((product) => product.is_active).length} aktiv
        </span>
      </div>

      <Show when={error()}>
        <p class="feedback feedback-error" role="alert">{error()}</p>
      </Show>

      <Show when={loading()}>
        <p class="loading-message">Produkte werden geladen …</p>
      </Show>

      <Show when={!loading() && visibleProducts().length === 0}>
        <div class="empty-state">
          <strong>Noch keine Produkte</strong>
          <p>Lege Produkte an, die später für Bestände und Chargen verwendet werden.</p>
        </div>
      </Show>

      <div class="product-list">
        <For each={visibleProducts()}>
          {(product) => (
            <article class="product-card">
              <span class="product-symbol" aria-hidden="true">▦</span>
              <div class="product-copy">
                <strong>{product.name}</strong>
                <small>
                  {product.manufacturer ? product.manufacturer + " · " : ""}
                  {product.unit}
                  {!product.is_active ? " · Inaktiv" : ""}
                </small>
                <Show when={product.description}>
                  <p class="product-description">{product.description}</p>
                </Show>
              </div>
              <div class="product-actions">
                <button
                  class="icon-button"
                  type="button"
                  aria-label={`${product.name} bearbeiten`}
                  disabled={busy()}
                  onClick={() => beginEdit(product)}
                >
                  Bearbeiten
                </button>
                <button
                  class="icon-button"
                  type="button"
                  disabled={busy()}
                  onClick={() => void toggleActive(product)}
                >
                  {product.is_active ? "Deaktivieren" : "Aktivieren"}
                </button>
              </div>
            </article>
          )}
        </For>
      </div>

      <label class="inactive-toggle">
        <input
          type="checkbox"
          checked={showInactive()}
          onChange={(event) => setShowInactive(event.currentTarget.checked)}
        />
        Inaktive Produkte anzeigen
      </label>

      <form id="product-form" class="product-form" onSubmit={submit}>
        <h3>{editingId() ? "Produkt bearbeiten" : "Produkt hinzufügen"}</h3>
        <label class="field">
          <span>Name</span>
          <input
            name="name"
            type="text"
            placeholder="z. B. Einmalhandschuhe"
            minlength="1"
            maxlength="180"
            required
            disabled={busy()}
          />
        </label>
        <label class="field">
          <span>Hersteller (optional)</span>
          <input
            name="manufacturer"
            type="text"
            placeholder="z. B. Herstellername"
            maxlength="180"
            disabled={busy()}
          />
        </label>
        <label class="field">
          <span>Einheit</span>
          <input
            name="unit"
            type="text"
            placeholder="stk"
            value="stk"
            maxlength="24"
            required
            disabled={busy()}
          />
          <small class="field-hint">Standard: stk (Stück)</small>
        </label>
        <label class="field">
          <span>Beschreibung (optional)</span>
          <textarea
            name="description"
            rows="3"
            maxlength="4000"
            placeholder="Weitere Angaben zum Produkt …"
            disabled={busy()}
          />
        </label>
        <button class="primary-button" type="submit" disabled={busy()}>
          {busy() ? "Speichert …" : editingId() ? "Änderungen speichern" : "Produkt erstellen"}
        </button>
        <Show when={editingId()}>
          <button class="secondary-button" type="button" disabled={busy()} onClick={cancelEdit}>
            Abbrechen
          </button>
        </Show>
      </form>
    </section>
  );
}
