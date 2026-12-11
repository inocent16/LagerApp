import { For, Show, createSignal, onMount } from "solid-js";
import type { User } from "@supabase/supabase-js";
import { supabase, hasSupabaseConfig } from "~/lib/supabase/client";
import type { Location, MovementType, Page, Product, StockItem, StockMovement, WorkspaceMembership } from "~/lib/types";
import { locationSchema, productSchema, quantitySchema, stockSchema } from "~/lib/validation";

type Modal = "" | "location" | "product" | "stock" | "remove" | "transfer";
type ExpiryFilter = "all" | "soon" | "expired" | "none";

const nav: { id: Page; label: string; icon: string }[] = [
  { id: "overview", label: "Übersicht", icon: "⌂" },
  { id: "stock", label: "Bestand", icon: "▤" },
  { id: "locations", label: "Standorte", icon: "⌖" },
  { id: "movements", label: "Bewegungen", icon: "↔" },
];

const today = () => { const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dateLabel = (value: string | null) => value
  ? new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value + "T12:00:00"))
  : "Kein Ablaufdatum";
const quantityLabel = (value: number, unit: string) =>
  new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 }).format(value) + " " + unit;
const expiryState = (value: string | null) => {
  if (!value) return "none";
  const days = Math.ceil((new Date(value + "T00:00:00").getTime() - new Date(today() + "T00:00:00").getTime()) / 86400000);
  return days < 0 ? "expired" : days <= 30 ? "soon" : "valid";
};
const movementLabel = (type: MovementType) =>
  type === "receipt" ? "Einlagerung" : type === "transfer" ? "Umlagerung" : "Entnahme";
const errorText = (error: unknown) => error instanceof Error ? error.message : "Ein unbekannter Fehler ist aufgetreten.";

export default function LagerApp() {
  const [user, setUser] = createSignal<User | null>(null);
  const [memberships, setMemberships] = createSignal<WorkspaceMembership[]>([]);
  const [workspaceId, setWorkspaceId] = createSignal("");
  const [locations, setLocations] = createSignal<Location[]>([]);
  const [products, setProducts] = createSignal<Product[]>([]);
  const [stock, setStock] = createSignal<StockItem[]>([]);
  const [movements, setMovements] = createSignal<StockMovement[]>([]);
  const [page, setPage] = createSignal<Page>("overview");
  const [selectedLocation, setSelectedLocation] = createSignal("");
  const [search, setSearch] = createSignal("");
  const [expiryFilter, setExpiryFilter] = createSignal<ExpiryFilter>("all");
  const [selectedRows, setSelectedRows] = createSignal<string[]>([]);
  const [modal, setModal] = createSignal<Modal>("");
  const [activeItem, setActiveItem] = createSignal<StockItem | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [saving, setSaving] = createSignal(false);
  const [message, setMessage] = createSignal("");
  const [error, setError] = createSignal("");
  const [authMode, setAuthMode] = createSignal<"signin" | "signup">("signin");
  const [workspaceName, setWorkspaceName] = createSignal("");

  const activeLocations = () => locations().filter((item) => item.is_active);
  const activeProducts = () => products().filter((item) => item.is_active);
  const currentWorkspace = () => memberships().find((item) => item.workspace_id === workspaceId());
  const product = (id: string) => products().find((item) => item.id === id);
  const location = (id: string | null) => id ? locations().find((item) => item.id === id) : undefined;
  const stockForLocation = () => stock().filter((item) => !selectedLocation() || item.location_id === selectedLocation());
  const filteredStock = () => stockForLocation().filter((item) => {
    const productName = product(item.product_id)?.name ?? "";
    const query = search().trim().toLocaleLowerCase("de");
    const matchesSearch = !query || productName.toLocaleLowerCase("de").includes(query) || item.batch_number.toLocaleLowerCase("de").includes(query);
    const state = expiryState(item.expiry_date);
    const matchesExpiry = expiryFilter() === "all" ||
      (expiryFilter() === "soon" && state === "soon") ||
      (expiryFilter() === "expired" && state === "expired") ||
      (expiryFilter() === "none" && state === "none");
    return matchesSearch && matchesExpiry;
  });
  const expiring = () => stock().filter((item) => expiryState(item.expiry_date) === "soon" || expiryState(item.expiry_date) === "expired")
    .sort((a, b) => (a.expiry_date ?? "").localeCompare(b.expiry_date ?? ""));
  const distinctProductsInStock = () => new Set(stock().map((item) => item.product_id)).size;
  const workspaceLabel = () => currentWorkspace()?.workspaces?.name ?? "Mein Lager";

  const flash = (text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage(""), 3500);
  };

  async function loadMemberships(activeUser: User) {
    if (!supabase) return;
    const { data, error: queryError } = await supabase
      .from("workspace_members")
      .select("workspace_id, role, workspaces(name)")
      .eq("user_id", activeUser.id);
    if (queryError) throw queryError;
    const rows = (data ?? []) as unknown as WorkspaceMembership[];
    setMemberships(rows);
    if (rows.length) {
      const nextId = rows.some((row) => row.workspace_id === workspaceId()) ? workspaceId() : rows[0].workspace_id;
      setWorkspaceId(nextId);
      await loadData(nextId);
    } else {
      setWorkspaceId("");
      clearData();
    }
  }

  function clearData() {
    setLocations([]);
    setProducts([]);
    setStock([]);
    setMovements([]);
  }

  async function loadData(id = workspaceId()) {
    if (!supabase || !id) return;
    setLoading(true);
    setError("");
    try {
      const [locationResult, productResult, stockResult, movementResult] = await Promise.all([
        supabase.from("locations").select("*").eq("workspace_id", id).order("name"),
        supabase.from("products").select("*").eq("workspace_id", id).order("name"),
        supabase.from("stock_items").select("*").eq("workspace_id", id).order("expiry_date", { ascending: true, nullsFirst: false }),
        supabase.from("stock_movements").select("*").eq("workspace_id", id).order("created_at", { ascending: false }).limit(200),
      ]);
      for (const result of [locationResult, productResult, stockResult, movementResult]) {
        if (result.error) throw result.error;
      }
      setLocations((locationResult.data ?? []) as Location[]);
      setProducts((productResult.data ?? []) as Product[]);
      setStock((stockResult.data ?? []) as StockItem[]);
      setMovements((movementResult.data ?? []) as StockMovement[]);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }

  onMount(async () => {
    if (!supabase) { setLoading(false); return; }
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        setUser(data.session.user);
        await loadMemberships(data.session.user);
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
    supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        void loadMemberships(session.user).catch((cause) => setError(errorText(cause)));
      } else {
        setMemberships([]);
        setWorkspaceId("");
        clearData();
      }
    });
  });

  async function authenticate(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setSaving(true); setError("");
    try {
      const result = authMode() === "signin"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
      if (result.error) throw result.error;
      if (result.data.user) {
        setUser(result.data.user);
        if (result.data.session) await loadMemberships(result.data.user);
        else flash("Bitte bestätige deine E-Mail-Adresse, bevor du dich anmeldest.");
      }
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function createWorkspace(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;
    const name = workspaceName().trim();
    if (!name) return;
    setSaving(true); setError("");
    try {
      const { data, error: rpcError } = await supabase.rpc("create_workspace", { p_name: name });
      if (rpcError) throw rpcError;
      const { data: membership, error: memberError } = await supabase
        .from("workspace_members").select("workspace_id, role, workspaces(name)").eq("workspace_id", data).single();
      if (memberError) throw memberError;
      const rows = [...memberships(), membership as unknown as WorkspaceMembership];
      setMemberships(rows);
      setWorkspaceId(data);
      await loadData(data);
      flash("Workspace wurde angelegt.");
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function saveLocation(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const parsed = locationSchema.safeParse({ name: form.get("name"), code: form.get("code") });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Ungültige Eingabe."); return; }
    setSaving(true); setError("");
    try {
      const { error: insertError } = await supabase.from("locations").insert({
        workspace_id: workspaceId(), name: parsed.data.name, code: parsed.data.code || null,
      });
      if (insertError) throw insertError;
      setModal(""); await loadData(); flash("Standort angelegt.");
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function saveProduct(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const parsed = productSchema.safeParse({
      name: form.get("name"), manufacturer: form.get("manufacturer"),
      description: form.get("description"), unit: form.get("unit"),
    });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Ungültige Eingabe."); return; }
    setSaving(true); setError("");
    try {
      const { error: insertError } = await supabase.from("products").insert({
        workspace_id: workspaceId(), ...parsed.data,
        manufacturer: parsed.data.manufacturer || null,
        description: parsed.data.description || null,
      });
      if (insertError) throw insertError;
      setModal(""); await loadData(); flash("Produkt angelegt.");
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function saveStock(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const raw = {
      location_id: form.get("location_id"), product_id: form.get("product_id"),
      batch_number: form.get("batch_number"), quantity: form.get("quantity"),
      expiry_date: form.get("expiry_date") || undefined,
    };
    const parsed = stockSchema.safeParse(raw);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Ungültige Eingabe."); return; }
    setSaving(true); setError("");
    try {
      const { error: rpcError } = await supabase.rpc("add_stock", {
        p_workspace_id: workspaceId(), p_location_id: parsed.data.location_id,
        p_product_id: parsed.data.product_id, p_batch_number: parsed.data.batch_number,
        p_expiry_date: parsed.data.expiry_date || null, p_quantity: parsed.data.quantity,
        p_idempotency_key: crypto.randomUUID(), p_note: null,
      });
      if (rpcError) throw rpcError;
      setModal(""); await loadData(); flash("Bestand wurde eingelagert.");
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function removeItem(item: StockItem, quantity: number, note: string | null = null) {
    if (!supabase) return;
    const { error: rpcError } = await supabase.rpc("remove_stock", {
      p_workspace_id: workspaceId(), p_source_stock_item_id: item.id,
      p_quantity: quantity, p_idempotency_key: crypto.randomUUID(), p_note: note,
    });
    if (rpcError) throw rpcError;
  }

  async function submitRemoval(event: SubmitEvent) {
    event.preventDefault();
    const item = activeItem();
    if (!item) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const parsed = quantitySchema.safeParse(form.get("quantity"));
    if (!parsed.success) { setError("Bitte eine gültige positive Menge mit maximal drei Nachkommastellen eingeben."); return; }
    if (parsed.data > Number(item.quantity)) { setError("Die Entnahmemenge überschreitet den verfügbaren Bestand."); return; }
    setSaving(true); setError("");
    try {
      await removeItem(item, parsed.data, String(form.get("note") ?? "").trim() || null);
      setModal(""); setActiveItem(null); await loadData(); flash("Entnahme gebucht.");
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function submitTransfer(event: SubmitEvent) {
    event.preventDefault();
    const item = activeItem();
    if (!item || !supabase) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const target = String(form.get("to_location_id") ?? "");
    const parsed = quantitySchema.safeParse(form.get("quantity"));
    if (!target || target === item.location_id) { setError("Bitte einen anderen Zielstandort auswählen."); return; }
    if (!parsed.success || parsed.data > Number(item.quantity)) { setError("Bitte eine gültige Menge innerhalb des verfügbaren Bestands eingeben."); return; }
    setSaving(true); setError("");
    try {
      const { error: rpcError } = await supabase.rpc("transfer_stock", {
        p_workspace_id: workspaceId(), p_source_stock_item_id: item.id,
        p_to_location_id: target, p_quantity: parsed.data,
        p_idempotency_key: crypto.randomUUID(), p_note: String(form.get("note") ?? "").trim() || null,
      });
      if (rpcError) throw rpcError;
      setModal(""); setActiveItem(null); await loadData(); flash("Umlagerung abgeschlossen.");
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function archiveLocation(item: Location) {
    if (!supabase || !window.confirm(`Standort „${item.name}“ archivieren? Vorhandene Bestände bleiben erhalten.`)) return;
    const { error: updateError } = await supabase.from("locations").update({ is_active: false }).eq("id", item.id).eq("workspace_id", workspaceId());
    if (updateError) setError(errorText(updateError));
    else { await loadData(); flash("Standort archiviert."); }
  }

  async function archiveProduct(item: Product) {
    if (!supabase || !window.confirm(`Produkt „${item.name}“ archivieren? Historische Bestände bleiben erhalten.`)) return;
    const { error: updateError } = await supabase.from("products").update({ is_active: false }).eq("id", item.id).eq("workspace_id", workspaceId());
    if (updateError) setError(errorText(updateError));
    else { await loadData(); flash("Produkt archiviert."); }
  }

  async function bulkRemove() {
    const items = stock().filter((item) => selectedRows().includes(item.id));
    if (!items.length || !window.confirm(`${items.length} Position(en) vollständig entnehmen?`)) return;
    setSaving(true); setError("");
    const failures: string[] = [];
    for (const item of items) {
      try { await removeItem(item, Number(item.quantity), "Sammelentnahme"); }
      catch (cause) { failures.push(`${item.batch_number}: ${errorText(cause)}`); }
    }
    setSaving(false); setSelectedRows([]); await loadData();
    if (failures.length) setError(`Nicht alle Positionen konnten entnommen werden: ${failures.join(" · ")}`);
    else flash(`${items.length} Position(en) entnommen.`);
  }

  async function signOut() {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(errorText(signOutError));
  }

  function openStock(locationId = "") {
    setSelectedLocation(locationId);
    setPage("stock");
    setSearch("");
    setExpiryFilter("all");
  }

  const pageTitle = () => page() === "overview" ? "Übersicht" :
    page() === "stock" ? "Bestand" : page() === "locations" ? "Standorte" : "Bewegungen";

  return (
    <Show when={hasSupabaseConfig} fallback={
      <main class="setup-screen">
        <div class="setup-card">
          <div class="brand-mark">L</div>
          <p class="eyebrow">LAGERAPP · EINRICHTUNG</p>
          <h1>Fast startklar.</h1>
          <p>Die Supabase-Verbindung fehlt noch. Lege eine lokale <code>.env</code>-Datei mit den beiden Variablen aus <code>.env.example</code> an.</p>
        </div>
      </main>
    }>
      <Show when={user()} fallback={
        <main class="auth-screen">
          <div class="auth-brand"><div class="brand-mark">L</div><span>LagerApp</span></div>
          <section class="auth-card">
            <p class="eyebrow">DEIN LAGER. DEIN ÜBERBLICK.</p>
            <h1>{authMode() === "signin" ? "Willkommen zurück." : "Konto erstellen."}</h1>
            <p class="muted">{authMode() === "signin" ? "Melde dich an, um deine Bestände zu verwalten." : "Starte mit deinem eigenen Lager-Workspace."}</p>
            <form onSubmit={authenticate} class="form-stack">
              <label>E-Mail-Adresse<input name="email" type="email" autocomplete="email" required placeholder="name@unternehmen.de" /></label>
              <label>Passwort<input name="password" type="password" autocomplete={authMode() === "signin" ? "current-password" : "new-password"} minlength="8" required placeholder="Mindestens 8 Zeichen" /></label>
              <button class="button button-primary full" type="submit" disabled={saving()}>{saving() ? "Einen Moment …" : authMode() === "signin" ? "Anmelden" : "Konto erstellen"}</button>
            </form>
            <button class="text-button" onClick={() => { setAuthMode(authMode() === "signin" ? "signup" : "signin"); setError(""); }}>
              {authMode() === "signin" ? "Noch kein Konto? Registrieren" : "Bereits registriert? Anmelden"}
            </button>
            <Show when={error()}><p class="form-error">{error()}</p></Show>
          </section>
        </main>
      }>
        <Show when={workspaceId()} fallback={
          <main class="setup-screen">
            <section class="setup-card">
              <div class="brand-mark">L</div>
              <p class="eyebrow">DEIN ERSTER SCHRITT</p>
              <h1>Wie heißt dein Lager?</h1>
              <p class="muted">Ein Workspace bündelt Standorte, Produkte und Bestandsbewegungen deines Teams.</p>
              <form class="form-stack" onSubmit={createWorkspace}>
                <label>Name des Workspaces<input value={workspaceName()} onInput={(event) => setWorkspaceName(event.currentTarget.value)} required maxlength="120" placeholder="z. B. Zentrallager" /></label>
                <button class="button button-primary full" disabled={saving()}>{saving() ? "Wird erstellt …" : "Workspace erstellen"}</button>
              </form>
              <Show when={error()}><p class="form-error">{error()}</p></Show>
              <button class="text-button" onClick={signOut}>Abmelden</button>
            </section>
          </main>
        }>
          <div class="app-shell">
            <aside class="sidebar">
              <a class="brand" href="/" aria-label="LagerApp Startseite"><span class="brand-mark">L</span><span>LagerApp</span></a>
              <div class="workspace-switch"><span class="workspace-dot"></span><select aria-label="Workspace wechseln" value={workspaceId()} onChange={async (event) => { const id = event.currentTarget.value; setWorkspaceId(id); setSelectedLocation(""); await loadData(id); }}><For each={memberships()}>{(item) => <option value={item.workspace_id}>{item.workspaces?.name ?? "Mein Lager"}</option>}</For></select><span class="chevron">⌄</span></div>
              <p class="nav-caption">MENÜ</p>
              <nav class="side-nav" aria-label="Hauptnavigation">
                <For each={nav}>{(item) =>
                  <button classList={{ "nav-item": true, active: page() === item.id }} onClick={() => { setPage(item.id); setSelectedLocation(""); }}>
                    <span class="nav-icon">{item.icon}</span><span>{item.label}</span>
                    <Show when={item.id === "stock"}><span class="nav-count">{stock().length}</span></Show>
                  </button>
                }</For>
              </nav>
              <div class="sidebar-bottom">
                <div class="profile-row"><div class="avatar">{(user()?.email?.[0] ?? "U").toUpperCase()}</div><div class="profile-copy"><strong>{user()?.email?.split("@")[0]}</strong><span>{user()?.email}</span></div></div>
                <button class="logout-button" onClick={signOut}>Abmelden ↗</button>
              </div>
            </aside>

            <main class="main-area">
              <header class="topbar">
                <div><p class="breadcrumb">LAGERAPP <span>/</span> {pageTitle().toUpperCase()}</p><h1>{pageTitle()}</h1></div>
                <div class="top-actions">
                  <span class="today-label">{new Intl.DateTimeFormat("de-DE", { dateStyle: "long" }).format(new Date())}</span>
                  <button class="button button-primary" onClick={() => setModal("stock")}>＋ Einlagern</button>
                </div>
              </header>

              <Show when={message()}><div class="toast" role="status">✓ {message()}</div></Show>
              <Show when={error()}><div class="alert" role="alert"><span>{error()}</span><button onClick={() => setError("")} aria-label="Meldung schließen">×</button></div></Show>
              <Show when={loading()}><div class="loading-line">Daten werden geladen …</div></Show>

              <Show when={page() === "overview"}>
                <section class="welcome-banner">
                  <div class="welcome-copy"><p class="eyebrow light">DEIN LAGER AUF EINEN BLICK</p><h2>Alles an seinem Platz.</h2><p>Behalte Standorte, Chargen und Mengen im Blick – einfach und übersichtlich.</p></div>
                  <div class="banner-art" aria-hidden="true"><div class="art-box art-one"></div><div class="art-box art-two"></div><div class="art-box art-three"></div><div class="art-shelf"></div></div>
                </section>
                <section class="stats-grid">
                  <article class="stat-card"><div class="stat-icon blue">⌖</div><span>Aktive Standorte</span><strong>{activeLocations().length}</strong><small>im Workspace</small></article>
                  <article class="stat-card"><div class="stat-icon red">▤</div><span>Chargen / Posten</span><strong>{stock().length}</strong><small>aktuell eingelagert</small></article>
                  <article class="stat-card"><div class="stat-icon green">◫</div><span>Produkte im Bestand</span><strong>{distinctProductsInStock()}</strong><small>mit aktuellem Bestand</small></article>
                </section>
                <section class="section-block">
                  <div class="section-heading"><div><p class="eyebrow">AUFMERKSAM BLEIBEN</p><h2>Läuft bald ab</h2><p class="muted">Chargen mit Ablaufdatum innerhalb der nächsten 30 Tage oder bereits überschritten.</p></div><button class="text-button" onClick={() => { setPage("stock"); setExpiryFilter("soon"); }}>Bestand ansehen →</button></div>
                  <Show when={expiring().length} fallback={<div class="empty-card"><span class="empty-icon">✓</span><strong>Alles im grünen Bereich</strong><p>Aktuell gibt es keine bald ablaufenden oder abgelaufenen Chargen.</p></div>}>
                    <div class="table-card"><table><thead><tr><th>Produkt</th><th>Charge</th><th>Standort</th><th>Menge</th><th>Ablaufdatum</th><th>Status</th></tr></thead><tbody>
                      <For each={expiring().slice(0, 6)}>{(item) => <tr><td class="product-cell">{product(item.product_id)?.name ?? "Unbekannt"}</td><td>{item.batch_number}</td><td>{location(item.location_id)?.name ?? "–"}</td><td>{quantityLabel(Number(item.quantity), product(item.product_id)?.unit ?? "")}</td><td>{dateLabel(item.expiry_date)}</td><td><ExpiryBadge date={item.expiry_date} /></td></tr>}</For>
                    </tbody></table></div>
                  </Show>
                </section>
                <section class="section-block">
                  <div class="section-heading"><div><p class="eyebrow">SCHNELLZUGRIFF</p><h2>Deine Standorte</h2></div><button class="text-button" onClick={() => setPage("locations")}>Alle Standorte →</button></div>
                  <div class="location-grid">
                    <For each={activeLocations().slice(0, 3)}>{(item) => <button class="location-card" onClick={() => openStock(item.id)}><span class="location-card-icon">⌖</span><strong>{item.name}</strong><span>{stock().filter((row) => row.location_id === item.id).length} Posten</span><span class="card-arrow">↗</span></button>}</For>
                    <Show when={!activeLocations().length}><div class="empty-card"><strong>Noch keine Standorte</strong><p>Lege deinen ersten Lagerort an.</p><button class="button button-secondary" onClick={() => setModal("location")}>Standort anlegen</button></div></Show>
                  </div>
                </section>
              </Show>

              <Show when={page() === "locations"}>
                <section class="section-block">
                  <div class="section-heading"><div><p class="eyebrow">LAGERSTRUKTUR</p><h2>Alle Standorte</h2><p class="muted">Flache Standortliste – ohne verschachtelte Gebäude- oder Regalstruktur.</p></div><button class="button button-primary" onClick={() => setModal("location")}>＋ Standort anlegen</button></div>
                  <div class="location-grid">
                    <For each={locations()}>{(item) => <article classList={{ "location-card": true, archived: !item.is_active }}>
                      <span class="location-card-icon">⌖</span><strong>{item.name}</strong><span>{item.code || "Kein Standortcode"}</span><span class="location-stock-count">{stock().filter((row) => row.location_id === item.id).length} Posten</span>
                      <Show when={item.is_active}><button class="button button-secondary small" onClick={() => openStock(item.id)}>Bestand öffnen →</button><button class="icon-button archive-action" title="Standort archivieren" onClick={() => archiveLocation(item)}>⋯</button></Show>
                      <Show when={!item.is_active}><span class="status-pill status-muted">Archiviert</span></Show>
                    </article>}</For>
                    <Show when={!locations().length}><div class="empty-card"><strong>Hier ist noch Platz.</strong><p>Erstelle deinen ersten Standort, um Bestände einzulagern.</p><button class="button button-primary" onClick={() => setModal("location")}>Standort anlegen</button></div></Show>
                  </div>
                </section>
                <section class="section-block">
                  <div class="section-heading"><div><p class="eyebrow">STAMMDATEN</p><h2>Produkte</h2><p class="muted">Produkte werden einmalig im Workspace angelegt und an mehreren Standorten verwendet.</p></div><button class="button button-secondary" onClick={() => setModal("product")}>＋ Produkt anlegen</button></div>
                  <div class="table-card"><table><thead><tr><th>Produkt</th><th>Hersteller</th><th>Einheit</th><th>Status</th><th></th></tr></thead><tbody>
                    <For each={products()}>{(item) => <tr><td class="product-cell">{item.name}</td><td>{item.manufacturer || "–"}</td><td>{item.unit}</td><td><span classList={{ "status-pill": true, "status-muted": !item.is_active, "status-good": item.is_active }}>{item.is_active ? "Aktiv" : "Archiviert"}</span></td><td>{item.is_active ? <button class="text-button" onClick={() => archiveProduct(item)}>Archivieren</button> : null}</td></tr>}</For>
                  </tbody></table><Show when={!products().length}><p class="table-empty">Noch keine Produkte angelegt.</p></Show></div>
                </section>
              </Show>

              <Show when={page() === "stock"}>
                <section class="section-block">
                  <div class="stock-toolbar">
                    <div class="stock-actions"><button class="button button-primary" onClick={() => setModal("stock")}>＋ Einlagern</button><button class="button button-secondary" onClick={() => setModal("product")}>Produkt anlegen</button><button class="button button-secondary" disabled={!selectedRows().length || saving()} onClick={bulkRemove}>Sammelentnahme ({selectedRows().length})</button></div>
                    <div class="stock-filters">
                      <select aria-label="Standort auswählen" value={selectedLocation()} onChange={(event) => setSelectedLocation(event.currentTarget.value)}><option value="">Alle Standorte</option><For each={activeLocations()}>{(item) => <option value={item.id}>{item.name}</option>}</For></select>
                      <input aria-label="Bestand durchsuchen" value={search()} onInput={(event) => setSearch(event.currentTarget.value)} placeholder="Produkt oder Charge suchen …" />
                    </div>
                  </div>
                  <div class="filter-tabs" role="group" aria-label="Ablauffilter">
                    <For each={[["all","Alle Chargen"],["soon","Läuft bald ab"],["expired","Abgelaufen"],["none","Ohne Ablaufdatum"]] as [ExpiryFilter,string][]}>{([id,label]) => <button classList={{ "filter-tab": true, active: expiryFilter() === id }} onClick={() => setExpiryFilter(id)}>{label}</button>}</For>
                  </div>
                  <div class="table-card stock-table"><table><thead><tr><th><input type="checkbox" aria-label="Alle sichtbaren auswählen" checked={filteredStock().length > 0 && filteredStock().every((item) => selectedRows().includes(item.id))} onChange={(event) => setSelectedRows(event.currentTarget.checked ? filteredStock().map((item) => item.id) : [])} /></th><th>Produkt</th><th>Charge</th><th>Standort</th><th>Menge</th><th>Ablaufdatum</th><th>Status</th><th>Aktionen</th></tr></thead><tbody>
                    <For each={filteredStock()}>{(item) => <tr><td><input type="checkbox" aria-label={`${item.batch_number} auswählen`} checked={selectedRows().includes(item.id)} onChange={(event) => setSelectedRows(event.currentTarget.checked ? [...selectedRows(), item.id] : selectedRows().filter((id) => id !== item.id))} /></td><td class="product-cell">{product(item.product_id)?.name ?? "Unbekannt"}</td><td>{item.batch_number}</td><td>{location(item.location_id)?.name ?? "–"}</td><td class="quantity-cell">{quantityLabel(Number(item.quantity), product(item.product_id)?.unit ?? "")}</td><td>{dateLabel(item.expiry_date)}</td><td><ExpiryBadge date={item.expiry_date} /></td><td><div class="row-actions"><button class="text-button" onClick={() => { setActiveItem(item); setModal("remove"); }}>Entnehmen</button><button class="text-button" onClick={() => { setActiveItem(item); setModal("transfer"); }}>Umlagern</button></div></td></tr>}</For>
                    </tbody></table><Show when={!filteredStock().length}><div class="table-empty">Keine passenden Bestandspositionen gefunden.</div></Show></div>
                </section>
              </Show>

              <Show when={page() === "movements"}>
                <section class="section-block">
                  <div class="section-heading"><div><p class="eyebrow">NACHVOLLZIEHBARKEIT</p><h2>Bewegungshistorie</h2><p class="muted">Unveränderliche Historie der Einlagerungen, Entnahmen und Umlagerungen.</p></div></div>
                  <div class="table-card"><table><thead><tr><th>Vorgang</th><th>Produkt / Charge</th><th>Von</th><th>Nach</th><th>Menge</th><th>Benutzer</th><th>Zeitpunkt</th></tr></thead><tbody>
                    <For each={movements()}>{(item) => <tr><td><span classList={{ "movement-type": true, receipt: item.movement_type === "receipt", transfer: item.movement_type === "transfer", removal: item.movement_type === "removal" }}>{movementLabel(item.movement_type)}</span></td><td><strong>{product(item.product_id)?.name ?? "Produkt archiviert"}</strong><small class="sub-cell">{item.batch_number}</small></td><td>{location(item.from_location_id)?.name ?? "–"}</td><td>{location(item.to_location_id)?.name ?? "–"}</td><td>{quantityLabel(Number(item.quantity), item.unit)}</td><td><span class="actor-id" title={item.actor_user_id}>{item.actor_user_id.slice(0, 8)}…</span></td><td>{new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(new Date(item.created_at))}</td></tr>}</For>
                  </tbody></table><Show when={!movements().length}><div class="table-empty">Noch keine Bewegungen vorhanden.</div></Show></div>
                </section>
              </Show>
            </main>

            <nav class="mobile-nav" aria-label="Mobile Navigation">
              <For each={nav}>{(item) => <button classList={{ active: page() === item.id }} onClick={() => { setPage(item.id); setSelectedLocation(""); }}><span>{item.icon}</span><small>{item.label}</small></button>}</For>
            </nav>
          </div>

          <Show when={modal()}>
            <div class="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) { setModal(""); setError(""); } }}>
              <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
                <div class="modal-heading"><div><p class="eyebrow">LAGERAPP</p><h2 id="modal-title">{modal() === "location" ? "Standort anlegen" : modal() === "product" ? "Produkt anlegen" : modal() === "stock" ? "Bestand einlagern" : modal() === "remove" ? "Bestand entnehmen" : "Bestand umlagern"}</h2></div><button class="icon-button" onClick={() => { setModal(""); setError(""); }} aria-label="Dialog schließen">×</button></div>
                <Show when={modal() === "location"}>
                  <form class="form-stack" onSubmit={saveLocation}><label>Standortname<input name="name" required maxlength="120" placeholder="z. B. Halle A" /></label><label>Standortcode <span class="optional">(optional)</span><input name="code" maxlength="40" placeholder="z. B. HA-01" /></label><button class="button button-primary full" disabled={saving()}>{saving() ? "Wird gespeichert …" : "Standort speichern"}</button></form>
                </Show>
                <Show when={modal() === "product"}>
                  <form class="form-stack" onSubmit={saveProduct}><label>Produktname<input name="name" required maxlength="180" placeholder="z. B. Infusionslösung" /></label><label>Hersteller <span class="optional">(optional)</span><input name="manufacturer" maxlength="180" /></label><label>Einheit<input name="unit" required maxlength="24" placeholder="Stück, kg, Liter …" /></label><label>Beschreibung <span class="optional">(optional)</span><textarea name="description" rows="3" maxlength="4000" /></label><button class="button button-primary full" disabled={saving()}>{saving() ? "Wird gespeichert …" : "Produkt speichern"}</button></form>
                </Show>
                <Show when={modal() === "stock"}>
                  <Show when={activeLocations().length && activeProducts().length} fallback={<div class="inline-empty"><p>Zum Einlagern benötigst du mindestens einen aktiven Standort und ein aktives Produkt.</p><div class="inline-actions"><button class="button button-secondary" onClick={() => setModal("location")}>Standort anlegen</button><button class="button button-secondary" onClick={() => setModal("product")}>Produkt anlegen</button></div></div>}>
                    <form class="form-stack" onSubmit={saveStock}>
                      <label>Standort<select name="location_id" required value={selectedLocation() || activeLocations()[0]?.id}><For each={activeLocations()}>{(item) => <option value={item.id}>{item.name}</option>}</For></select></label>
                      <label>Produkt<select name="product_id" required><For each={activeProducts()}>{(item) => <option value={item.id}>{item.name} · {item.unit}</option>}</For></select></label>
                      <label>Chargennummer<input name="batch_number" required maxlength="120" placeholder="Charge / LOT" /></label>
                      <div class="form-grid"><label>Menge<input name="quantity" type="number" min="0.001" step="0.001" required placeholder="0,000" /></label><label>Ablaufdatum <span class="optional">(optional)</span><input name="expiry_date" type="date" min="1900-01-01" /></label></div>
                      <p class="form-hint">Gleiche Identitäten am selben Standort werden automatisch zusammengeführt. Unterschiedliche Ablaufdaten bleiben getrennte Posten.</p>
                      <button class="button button-primary full" disabled={saving()}>{saving() ? "Wird gebucht …" : "Einlagerung buchen"}</button>
                    </form>
                  </Show>
                </Show>
                <Show when={modal() === "remove" && activeItem()}>
                  <form class="form-stack" onSubmit={submitRemoval}><div class="selected-stock"><strong>{product(activeItem()!.product_id)?.name}</strong><span>Charge {activeItem()!.batch_number} · {location(activeItem()!.location_id)?.name}</span><b>Verfügbar: {quantityLabel(Number(activeItem()!.quantity), product(activeItem()!.product_id)?.unit ?? "")}</b></div><label>Entnahmemenge<input name="quantity" type="number" min="0.001" max={activeItem()!.quantity} step="0.001" required /></label><label>Notiz <span class="optional">(optional)</span><textarea name="note" rows="2" maxlength="1000" /></label><button class="button button-danger full" disabled={saving()}>{saving() ? "Wird gebucht …" : "Entnahme bestätigen"}</button></form>
                </Show>
                <Show when={modal() === "transfer" && activeItem()}>
                  <form class="form-stack" onSubmit={submitTransfer}><div class="selected-stock"><strong>{product(activeItem()!.product_id)?.name}</strong><span>Charge {activeItem()!.batch_number} · {location(activeItem()!.location_id)?.name}</span><b>Verfügbar: {quantityLabel(Number(activeItem()!.quantity), product(activeItem()!.product_id)?.unit ?? "")}</b></div><label>Zielstandort<select name="to_location_id" required><option value="">Bitte auswählen …</option><For each={activeLocations().filter((item) => item.id !== activeItem()!.location_id)}>{(item) => <option value={item.id}>{item.name}</option>}</For></select></label><label>Umlagermenge<input name="quantity" type="number" min="0.001" max={activeItem()!.quantity} step="0.001" required /></label><label>Notiz <span class="optional">(optional)</span><textarea name="note" rows="2" maxlength="1000" /></label><p class="form-hint">Ein passender Bestand am Ziel wird automatisch ergänzt. Die Umlagerung erfolgt atomar.</p><button class="button button-primary full" disabled={saving()}>{saving() ? "Wird gebucht …" : "Umlagerung bestätigen"}</button></form>
                </Show>
                <Show when={error()}><p class="form-error">{error()}</p></Show>
              </section>
            </div>
          </Show>
        </Show>
      </Show>
    </Show>
  );
}

function ExpiryBadge(props: { date: string | null }) {
  const state = expiryState(props.date);
  return <span classList={{ "status-pill": true, "status-good": state === "valid", "status-warning": state === "soon", "status-danger": state === "expired", "status-muted": state === "none" }}>
    {state === "valid" ? "Gültig" : state === "soon" ? "Läuft bald ab" : state === "expired" ? "Abgelaufen" : "Ohne Datum"}
  </span>;
}