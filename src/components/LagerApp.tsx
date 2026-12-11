import { For, Show, createSignal, onSettled } from "solid-js";
import type { User } from "@supabase/supabase-js";
import { supabase, hasSupabaseConfig } from "~/lib/supabase/client";
import type { Location, MovementType, Page, Product, StockItem, StockMovement, WorkspaceMembership } from "~/lib/types";
import { locationSchema, productSchema, quantitySchema, stockEntrySchema } from "~/lib/validation";

type Modal = "" | "location" | "stock" | "remove" | "transfer" | "bulk-remove" | "refill" | "workspace";
type ExpiryFilter = "all" | "soon" | "expired" | "none";
type AdminUser = { id: string; email: string | null; created_at: string; last_sign_in_at: string | null; email_confirmed_at: string | null; banned_until: string | null; is_anonymous: boolean; provider: string | null };
type AdminWorkspace = { id: string; name: string; created_at: string };
type AdminMembership = { workspace_id: string; user_id: string; role: "owner" | "admin" | "member" };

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
  const [workspaceUsers, setWorkspaceUsers] = createSignal<Array<{ user_id: string; workspace_id: string; role: "owner" | "admin" | "member" }>>([]);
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
  const [selectedProductId, setSelectedProductId] = createSignal("");
  const [newProductMode, setNewProductMode] = createSignal(false);
  const [newProductRequestId, setNewProductRequestId] = createSignal("");
  const [stockRequestKey, setStockRequestKey] = createSignal("");
  const [operationRequestKey, setOperationRequestKey] = createSignal("");
  const [bulkRemovalRequests, setBulkRemovalRequests] = createSignal<Record<string, { key: string; quantity: number }>>({});
  const [selectedRefillRows, setSelectedRefillRows] = createSignal<string[]>([]);
  const [bulkSearch, setBulkSearch] = createSignal("");
  const [refillRequests, setRefillRequests] = createSignal<Record<string, { key: string; quantity: number; target: string }>>({});
  const [profileOpen, setProfileOpen] = createSignal(false);
  const [workspaceName, setWorkspaceName] = createSignal("");
  const [memberUserId, setMemberUserId] = createSignal("");
  const [memberRole, setMemberRole] = createSignal<"admin" | "member">("member");
  const [adminTab, setAdminTab] = createSignal<"workspaces" | "users">("workspaces");
  const [adminUsers, setAdminUsers] = createSignal<AdminUser[]>([]);
  const [adminWorkspaces, setAdminWorkspaces] = createSignal<AdminWorkspace[]>([]);
  const [adminWorkspaceId, setAdminWorkspaceId] = createSignal("");
  const [userSearch, setUserSearch] = createSignal("");
  const [adminLoading, setAdminLoading] = createSignal(false);
  const [modal, setModal] = createSignal<Modal>("");
  const [activeItem, setActiveItem] = createSignal<StockItem | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [saving, setSaving] = createSignal(false);
  const [message, setMessage] = createSignal("");
  const [error, setError] = createSignal("");
  const [authMode, setAuthMode] = createSignal<"signin" | "signup">("signin");

  const activeLocations = () => locations().filter((item) => item.is_active);
  const activeProducts = () => products().filter((item) => item.is_active);
  const currentWorkspace = () => memberships().find((item) => item.workspace_id === workspaceId());
  const product = (id: string) => products().find((item) => item.id === id);
  const location = (id: string | null) => id ? locations().find((item) => item.id === id) : undefined;
  const stockForLocation = () => stock().filter((item) => item.location_id === selectedLocation());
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
  const isWorkspaceAdmin = () => currentWorkspace()?.role === "owner" || currentWorkspace()?.role === "admin";
  const canManageWorkspaces = () => memberships().some((item) => item.role === "owner" || item.role === "admin");
  const canAccessAdministration = () => user()?.app_metadata?.lagerapp_admin === true;
  const refillCandidates = () => stock().filter((item) => item.location_id !== selectedLocation() && !!location(item.location_id)?.is_active && !!product(item.product_id)?.is_active);
  const selectedAdminWorkspace = () => adminWorkspaces().find((item) => item.id === adminWorkspaceId());
  const selectedWorkspaceMembers = () => workspaceUsers().filter((item) => item.workspace_id === adminWorkspaceId());
  const filteredAdminUsers = () => {
    const query = userSearch().trim().toLocaleLowerCase("de");
    return adminUsers().filter((item) => !query || (item.email ?? "").toLocaleLowerCase("de").includes(query) || item.id.toLowerCase().includes(query));
  };
  const userIsBanned = (item: AdminUser) => !!item.banned_until && new Date(item.banned_until).getTime() > Date.now();
  const userIsWorkspaceOwner = (userId: string) => workspaceUsers().some((member) => member.user_id === userId && member.role === "owner");
  const userWorkspaceNames = (userId: string) => workspaceUsers().filter((item) => item.user_id === userId)
    .map((item) => adminWorkspaces().find((workspace) => workspace.id === item.workspace_id)?.name ?? "Workspace").join(", ");

  const flash = (text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage(""), 3500);
  };

  async function callAdmin(action: string, payload: Record<string, unknown> = {}) {
    if (!supabase) throw new Error("Supabase ist nicht konfiguriert.");
    const { data, error: invokeError } = await supabase.functions.invoke("admin-console", { body: { action, ...payload } });
    if (invokeError) throw invokeError;
    if (data?.error) throw new Error(String(data.error));
    return data;
  }

  async function loadAdminConsole() {
    if (!canAccessAdministration() || !supabase) return;
    setAdminLoading(true); setError("");
    try {
      const data = await callAdmin("list");
      const users = (data.users ?? []) as AdminUser[];
      const workspaces = (data.workspaces ?? []) as AdminWorkspace[];
      const adminMembers = (data.memberships ?? []) as AdminMembership[];
      setAdminUsers(users);
      setAdminWorkspaces(workspaces);
      setWorkspaceUsers(adminMembers);
      const nextId = workspaces.some((item) => item.id === adminWorkspaceId()) ? adminWorkspaceId()
        : workspaces.some((item) => item.id === workspaceId()) ? workspaceId() : workspaces[0]?.id ?? "";
      setAdminWorkspaceId(nextId);
      setWorkspaceName(workspaces.find((item) => item.id === nextId)?.name ?? "");
    } catch (cause) { setError(errorText(cause)); }
    finally { setAdminLoading(false); }
  }

  async function loadMemberships(activeUser: User) {
    if (!supabase) return;
    const { data, error: queryError } = await supabase
      .from("workspace_members")
      .select("workspace_id, role, workspaces(name)")
      .eq("user_id", activeUser.id);
    if (queryError) throw queryError;
    const rows = (data ?? []) as unknown as WorkspaceMembership[];
    setMemberships(rows);
    setWorkspaceUsers([]);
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
      const loadedLocations = (locationResult.data ?? []) as Location[];
      setLocations(loadedLocations);
      if (!loadedLocations.some((item) => item.id === selectedLocation() && item.is_active)) {
        setSelectedLocation(loadedLocations.find((item) => item.is_active)?.id ?? "");
      }
      setProducts((productResult.data ?? []) as Product[]);
      setStock((stockResult.data ?? []) as StockItem[]);
      setMovements((movementResult.data ?? []) as StockMovement[]);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }

  onSettled(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const activeUser = session?.user ?? null;
      setUser(activeUser);

      if (!activeUser) {
        setMemberships([]);
        setWorkspaceUsers([]);
        setAdminUsers([]);
        setAdminWorkspaces([]);
        setWorkspaceId("");
        clearData();
        setLoading(false);
        return;
      }

      // Token refreshes do not change workspace membership; avoid a full
      // reload every time Supabase rotates the access token.
      if (event === "TOKEN_REFRESHED") return;

      setLoading(true);
      void loadMemberships(activeUser)
        .catch((cause) => setError(errorText(cause)))
        .finally(() => setLoading(false));
    });

    return () => subscription.unsubscribe();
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
      if (result.data.user && !result.data.session) {
        flash("Bitte bestätige deine E-Mail-Adresse, bevor du dich anmeldest.");
      }
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function createWorkspace(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase || (!canManageWorkspaces() && !canAccessAdministration())) {
      setError("Nur Workspace-Administratoren dürfen Workspaces anlegen.");
      return;
    }
    const name = workspaceName().trim();
    if (!name) return;
    setSaving(true);
    setError("");
    try {
      let createdWorkspaceId = "";
      let membership: WorkspaceMembership;
      if (canAccessAdministration()) {
        const result = await callAdmin("create_workspace", { name });
        createdWorkspaceId = result.workspace.id as string;
        membership = { workspace_id: createdWorkspaceId, role: "owner", workspaces: { name } };
      } else {
        const { data, error: rpcError } = await supabase.rpc("create_workspace", { p_name: name });
        if (rpcError) throw rpcError;
        createdWorkspaceId = data as string;
        const { data: memberRow, error: memberError } = await supabase
          .from("workspace_members").select("workspace_id, role, workspaces(name)").eq("workspace_id", createdWorkspaceId).single();
        if (memberError) throw memberError;
        membership = memberRow as unknown as WorkspaceMembership;
      }
      setMemberships((rows) => [...rows.filter((row) => row.workspace_id !== createdWorkspaceId), membership]);
      setWorkspaceId(createdWorkspaceId);
      setAdminWorkspaceId(createdWorkspaceId);
      setSelectedLocation("");
      setWorkspaceName("");
      setModal("");
      await loadData(createdWorkspaceId);
      await loadAdminConsole();
      flash("Workspace wurde angelegt.");
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function saveWorkspaceSettings(event: SubmitEvent) {
    event.preventDefault();
    if (!canAccessAdministration() || !adminWorkspaceId()) { setError("Keine Berechtigung."); return; }
    const name = workspaceName().trim();
    if (!name || name.length > 120) { setError("Bitte einen Workspace-Namen mit maximal 120 Zeichen eingeben."); return; }
    setSaving(true); setError("");
    try {
      const data = await callAdmin("rename_workspace", { workspace_id: adminWorkspaceId(), name });
      setAdminWorkspaces((rows) => rows.map((item) => item.id === adminWorkspaceId() ? data.workspace as AdminWorkspace : item));
      setMemberships((rows) => rows.map((row) => row.workspace_id === adminWorkspaceId() ? { ...row, workspaces: { name } } : row));
      flash("Workspace wurde aktualisiert.");
    } catch (cause) { setError(errorText(cause)); } finally { setSaving(false); }
  }

  async function addWorkspaceMember(event: SubmitEvent) {
    event.preventDefault();
    if (!canAccessAdministration() || !adminWorkspaceId()) { setError("Bitte einen Workspace auswählen."); return; }
    const id = memberUserId();
    if (!id) { setError("Bitte einen Benutzer auswählen."); return; }
    setSaving(true); setError("");
    try {
      const data = await callAdmin("add_member", { workspace_id: adminWorkspaceId(), user_id: id, role: memberRole() });
      setWorkspaceUsers((rows) => [...rows.filter((row) => !(row.workspace_id === adminWorkspaceId() && row.user_id === id)), data.membership as AdminMembership]);
      setMemberUserId("");
      flash("Workspace-Zugriff wurde vergeben.");
    } catch (cause) { setError(errorText(cause)); } finally { setSaving(false); }
  }

  async function changeMemberRole(userId: string, role: "admin" | "member") {
    if (!canAccessAdministration() || !adminWorkspaceId() || userId === user()?.id) return;
    setSaving(true); setError("");
    try {
      const data = await callAdmin("update_member_role", { workspace_id: adminWorkspaceId(), user_id: userId, role });
      setWorkspaceUsers((rows) => rows.map((row) => row.workspace_id === adminWorkspaceId() && row.user_id === userId ? data.membership as AdminMembership : row));
      flash("Mitgliederrolle aktualisiert.");
    } catch (cause) { setError(errorText(cause)); } finally { setSaving(false); }
  }

  async function removeWorkspaceMember(userId: string) {
    if (!canAccessAdministration() || !adminWorkspaceId() || userId === user()?.id) return;
    const targetEmail = adminUsers().find((item) => item.id === userId)?.email ?? userId;
    if (!window.confirm("Soll " + targetEmail + " den Zugriff auf diesen Workspace verlieren?")) return;
    setSaving(true); setError("");
    try {
      await callAdmin("remove_member", { workspace_id: adminWorkspaceId(), user_id: userId });
      setWorkspaceUsers((rows) => rows.filter((row) => !(row.workspace_id === adminWorkspaceId() && row.user_id === userId)));
      flash("Workspace-Zugriff wurde entzogen.");
    } catch (cause) { setError(errorText(cause)); } finally { setSaving(false); }
  }

  async function toggleUserBan(account: AdminUser) {
    const banned = userIsBanned(account);
    if (account.id === user()?.id) return;
    const prompt = banned
      ? "Soll das Konto " + (account.email ?? account.id) + " wieder freigeschaltet werden?"
      : "Soll das Konto " + (account.email ?? account.id) + " gesperrt werden? Neue Anmeldungen und Token-Erneuerungen werden verhindert; ein bereits ausgestelltes Zugriffstoken kann bis zu seinem Ablauf noch gültig sein.";
    if (!window.confirm(prompt)) return;
    setSaving(true); setError("");
    try {
      const data = await callAdmin(banned ? "unban_user" : "ban_user", { user_id: account.id });
      setAdminUsers((rows) => rows.map((item) => item.id === account.id ? { ...item, banned_until: data.user.banned_until ?? null } : item));
      flash(banned ? "Konto wurde entsperrt." : "Konto wurde gesperrt.");
    } catch (cause) { setError(errorText(cause)); } finally { setSaving(false); }
  }

  async function saveLocation(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const parsed = locationSchema.safeParse({ name: form.get("name") });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Ungültige Eingabe."); return; }
    setSaving(true); setError("");
    try {
      const { error: insertError } = await supabase.from("locations").insert({
        workspace_id: workspaceId(), name: parsed.data.name,
      });
      if (insertError) throw insertError;
      setModal(""); await loadData(); flash("Standort angelegt.");
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  async function saveStock(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const productChoice = String(form.get("product_id") ?? "");
    const entry = stockEntrySchema.safeParse({
      location_id: form.get("location_id"),
      batch_number: form.get("batch_number"),
      quantity: form.get("quantity"),
      expiry_date: form.get("expiry_date") || undefined,
    });
    if (!entry.success) {
      setError(entry.error.issues[0]?.message ?? "Bitte prüfe deine Eingaben.");
      return;
    }

    let productId = productChoice;
    let parsedProduct: ReturnType<typeof productSchema.parse> | null = null;
    if (productChoice === "__new__") {
      const result = productSchema.safeParse({
        name: form.get("new_product_name"),
        manufacturer: form.get("new_product_manufacturer"),
        description: form.get("new_product_description"),
        unit: form.get("new_product_unit"),
      });
      if (!result.success) {
        setError(result.error.issues[0]?.message ?? "Bitte prüfe die Produktangaben.");
        return;
      }
      parsedProduct = result.data;
    } else if (!productChoice) {
      setError("Bitte wähle ein Produkt aus oder lege ein neues an.");
      return;
    }

    const requestKey = stockRequestKey() || crypto.randomUUID();
    setStockRequestKey(requestKey);
    setSaving(true);
    setError("");
    let createdProduct = false;
    try {
      if (parsedProduct) {
        // Keep the new product's UUID across retries. If the first response
        // was lost after the INSERT committed, look up that same row instead
        // of creating a duplicate product on the next submit.
        const productRequestId = newProductRequestId() || crypto.randomUUID();
        setNewProductRequestId(productRequestId);
        const { data, error: insertError } = await supabase.from("products").insert({
          id: productRequestId,
          workspace_id: workspaceId(),
          ...parsedProduct,
          manufacturer: parsedProduct.manufacturer || null,
          description: parsedProduct.description || null,
        }).select("*").single();

        let newProduct = data as Product | null;
        if (insertError) {
          const { data: existingProduct, error: lookupError } = await supabase
            .from("products")
            .select("*")
            .eq("id", productRequestId)
            .eq("workspace_id", workspaceId())
            .maybeSingle();
          if (lookupError || !existingProduct) throw insertError;
          newProduct = existingProduct as Product;
        }
        if (!newProduct) throw new Error("Das Produkt konnte nicht geladen werden.");
        productId = newProduct.id;
        setProducts((current) => {
          const withoutDuplicate = current.filter((item) => item.id !== newProduct!.id);
          return [...withoutDuplicate, newProduct!].sort((a, b) => a.name.localeCompare(b.name, "de"));
        });
        setSelectedProductId(productId);
        setNewProductMode(false);
        setNewProductRequestId("");
        createdProduct = true;
      }

      const { error: rpcError } = await supabase.rpc("add_stock", {
        p_workspace_id: workspaceId(),
        p_location_id: entry.data.location_id,
        p_product_id: productId,
        p_batch_number: entry.data.batch_number,
        p_expiry_date: entry.data.expiry_date || null,
        p_quantity: entry.data.quantity,
        p_idempotency_key: requestKey,
        p_note: null,
      });
      if (rpcError) throw rpcError;
      setModal("");
      setStockRequestKey("");
      await loadData();
      flash(createdProduct ? "Produkt angelegt und Bestand eingelagert." : "Bestand wurde eingelagert.");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }

  function openStockEntry() {
    const firstProduct = activeProducts()[0]?.id ?? "";
    setSelectedProductId(firstProduct);
    setNewProductMode(!firstProduct);
    setNewProductRequestId(firstProduct ? "" : crypto.randomUUID());
    setStockRequestKey(crypto.randomUUID());
    setError("");
    setModal("stock");
  }

  function openStockOperation(item: StockItem, action: "remove" | "transfer") {
    setActiveItem(item);
    setOperationRequestKey(crypto.randomUUID());
    setError("");
    setModal(action);
  }

  async function removeItem(
    item: StockItem,
    quantity: number,
    note: string | null = null,
    idempotencyKey: string = crypto.randomUUID(),
  ) {
    if (!supabase) return;
    const { error: rpcError } = await supabase.rpc("remove_stock", {
      p_workspace_id: workspaceId(), p_source_stock_item_id: item.id,
      p_quantity: quantity, p_idempotency_key: idempotencyKey, p_note: note,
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
      const requestKey = operationRequestKey() || crypto.randomUUID();
      setOperationRequestKey(requestKey);
      await removeItem(item, parsed.data, String(form.get("note") ?? "").trim() || null, requestKey);
      setModal(""); setActiveItem(null); setOperationRequestKey(""); await loadData(); flash("Entnahme gebucht.");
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
      const requestKey = operationRequestKey() || crypto.randomUUID();
      setOperationRequestKey(requestKey);
      const { error: rpcError } = await supabase.rpc("transfer_stock", {
        p_workspace_id: workspaceId(), p_source_stock_item_id: item.id,
        p_to_location_id: target, p_quantity: parsed.data,
        p_idempotency_key: requestKey, p_note: String(form.get("note") ?? "").trim() || null,
      });
      if (rpcError) throw rpcError;
      setModal(""); setActiveItem(null); setOperationRequestKey(""); await loadData(); flash("Umlagerung abgeschlossen.");
    } catch (cause) { setError(errorText(cause)); }
    finally { setSaving(false); }
  }

  function openBulkRemoval() {
    setSelectedRows([]);
    setBulkSearch("");
    setError("");
    setModal("bulk-remove");
  }

  async function submitBulkRemoval(event: SubmitEvent) {
    event.preventDefault();
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const items = stockForLocation().filter((item) => selectedRows().includes(item.id));
    const requests = items.map((item) => ({ item, parsed: quantitySchema.safeParse(form.get(`quantity_${item.id}`)) }));
    const invalid = requests.find(({ item, parsed }) => !parsed.success || (parsed.success && parsed.data > Number(item.quantity)));
    if (invalid) {
      setError(`Bitte prüfe die Entnahmemenge für ${product(invalid.item.product_id)?.name ?? invalid.item.batch_number}.`);
      return;
    }
    setSaving(true);
    setError("");
    const failures: Array<{ item: StockItem; error: string }> = [];
    for (const { item, parsed } of requests) {
      if (!parsed.success) continue;
      const quantity = parsed.data;
      const previous = bulkRemovalRequests()[item.id];
      const key = previous?.quantity === quantity ? previous.key : crypto.randomUUID();
      setBulkRemovalRequests((current) => ({ ...current, [item.id]: { key, quantity } }));
      try {
        await removeItem(item, quantity, "Sammelentnahme", key);
        setBulkRemovalRequests((current) => { const next = { ...current }; delete next[item.id]; return next; });
      } catch (cause) { failures.push({ item, error: errorText(cause) }); }
    }
    await loadData();
    const remaining = new Set(failures.filter(({ item }) => stock().some((row) => row.id === item.id)).map(({ item }) => item.id));
    setSelectedRows([...remaining]);
    if (remaining.size) {
      setError(`Nicht alle Positionen konnten entnommen werden: ${failures.map(({ item, error }) => `${item.batch_number}: ${error}`).join(" · ")}`);
    } else {
      setModal("");
      setSelectedRows([]);
      flash(`${requests.length} Position(en) entnommen.`);
    }
    setSaving(false);
  }

  function openRefill() {
    setSelectedRefillRows([]);
    setError("");
    setModal("refill");
  }

  async function submitRefill(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase || !selectedLocation()) { setError("Bitte zuerst einen Zielstandort auswählen."); return; }
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const items = refillCandidates().filter((item) => selectedRefillRows().includes(item.id));
    if (!items.length) { setError("Bitte wähle mindestens eine Position zum Auffüllen aus."); return; }
    const requests = items.map((item) => ({ item, parsed: quantitySchema.safeParse(form.get(`quantity_${item.id}`)) }));
    const invalid = requests.find(({ item, parsed }) => !parsed.success || (parsed.success && parsed.data > Number(item.quantity)));
    if (invalid) {
      setError(`Bitte prüfe die Auffüllmenge für ${product(invalid.item.product_id)?.name ?? invalid.item.batch_number}.`);
      return;
    }
    setSaving(true);
    setError("");
    const target = selectedLocation();
    const failures: Array<{ item: StockItem; error: string }> = [];
    for (const { item, parsed } of requests) {
      if (!parsed.success) continue;
      const quantity = parsed.data;
      const previous = refillRequests()[item.id];
      const key = previous?.quantity === quantity && previous.target === target ? previous.key : crypto.randomUUID();
      setRefillRequests((current) => ({ ...current, [item.id]: { key, quantity, target } }));
      try {
        const { error: rpcError } = await supabase.rpc("transfer_stock", {
          p_workspace_id: workspaceId(), p_source_stock_item_id: item.id,
          p_to_location_id: target, p_quantity: quantity, p_idempotency_key: key, p_note: "Auffüllen",
        });
        if (rpcError) throw rpcError;
        setRefillRequests((current) => { const next = { ...current }; delete next[item.id]; return next; });
      } catch (cause) { failures.push({ item, error: errorText(cause) }); }
    }
    await loadData();
    const remaining = new Set(failures.filter(({ item }) => stock().some((row) => row.id === item.id)).map(({ item }) => item.id));
    setSelectedRefillRows([...remaining]);
    if (remaining.size) {
      setError(`Nicht alle Positionen konnten aufgefüllt werden: ${failures.map(({ item, error }) => `${item.batch_number}: ${error}`).join(" · ")}`);
    } else {
      setModal("");
      setSelectedRefillRows([]);
      flash(`${requests.length} Position(en) aufgefüllt.`);
    }
    setSaving(false);
  }

    async function signOut() {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(errorText(signOutError));
  }

  function openStock(locationId = "") {
    setSelectedLocation(locationId || selectedLocation() || activeLocations()[0]?.id || "");
    setPage("stock");
    setSearch("");
    setExpiryFilter("all");
  }

  const pageTitle = () => page() === "overview" ? "Übersicht" :
    page() === "stock" ? "Bestand" : page() === "locations" ? "Standorte" :
    page() === "movements" ? "Bewegungen" : "Administration";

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
            <p class="muted">{authMode() === "signin" ? "Melde dich an, um deine Bestände zu verwalten." : "Erstelle dein Konto. Ein Administrator weist dir anschließend deinen Workspace zu."}</p>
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
        <Show when={workspaceId() || canAccessAdministration()} fallback={
          <main class="setup-screen"><section class="setup-card">
            <div class="brand-mark">L</div><p class="eyebrow">WORKSPACE-FREIGABE</p>
            <h1>Noch kein Lager freigegeben.</h1>
            <p class="muted">Dein Benutzerkonto ist noch keinem Workspace zugeordnet. Bitte wende dich an einen Administrator, damit er dir Zugriff gibt.</p>
            <Show when={error()}><p class="form-error">{error()}</p></Show>
            <button class="button button-secondary full" onClick={signOut}>Abmelden</button>
          </section></main>
        }>
          <div class="app-shell">
            <aside class="sidebar">
              <a class="brand" href="/" aria-label="LagerApp Startseite"><span class="brand-mark">L</span><span>LagerApp</span></a>
              <Show when={canManageWorkspaces() && memberships().length > 1} fallback={<div class="workspace-switch workspace-fixed"><span class="workspace-dot"></span><span>{workspaceLabel()}</span></div>}><div class="workspace-switch"><span class="workspace-dot"></span><select aria-label="Workspace wechseln" value={workspaceId()} onChange={async (event) => { const id = event.currentTarget.value; const membership = memberships().find((item) => item.workspace_id === id); setWorkspaceId(id); if (page() !== "administration") setWorkspaceName(membership?.workspaces?.name ?? ""); setSelectedLocation(""); setSelectedRows([]); await loadData(id); }}><For each={memberships()}>{(item) => <option value={item.workspace_id}>{item.workspaces?.name ?? "Mein Lager"}</option>}</For></select><span class="chevron">⌄</span></div></Show>
              <Show when={canManageWorkspaces()}><button class="workspace-create" onClick={() => { setWorkspaceName(""); setError(""); setModal("workspace"); }}>＋ Test-Workspace anlegen</button></Show>
              <p class="nav-caption">MENÜ</p>
              <nav class="side-nav" aria-label="Hauptnavigation">
                <For each={nav}>{(item) =>
                  <button class={{ "nav-item": true, active: page() === item.id }} onClick={() => { if (item.id === "stock") openStock(); else { setPage(item.id); setSelectedRows([]); } }}>
                    <span class="nav-icon">{item.icon}</span><span>{item.label}</span>
                    <Show when={item.id === "stock"}><span class="nav-count">{stock().length}</span></Show>
                  </button>
                }</For>
              </nav>
              <Show when={canAccessAdministration()}>
                <p class="nav-caption administration-caption">ADMINISTRATION</p>
                <nav class="side-nav" aria-label="Administration">
                  <button class={{ "nav-item": true, active: page() === "administration" }} onClick={() => {
                    setPage("administration"); setAdminTab("workspaces"); setError(""); void loadAdminConsole();
                  }}>
                    <span class="nav-icon">⚙</span><span>Administration</span>
                  </button>
                </nav>
              </Show>
              <div class="sidebar-bottom"></div>
            </aside>

            <main class="main-area">
              <header class="topbar">
                <div><p class="breadcrumb">LAGERAPP <span>/</span> {pageTitle().toUpperCase()}</p><h1>{pageTitle()}</h1></div>
                <div class="top-actions">
                  <span class="today-label">{new Intl.DateTimeFormat("de-DE", { dateStyle: "long" }).format(new Date())}</span>
                  <div class="profile-menu"><button class="profile-trigger" aria-label="Benutzermenü öffnen" aria-expanded={profileOpen() ? "true" : "false"} onClick={() => setProfileOpen(!profileOpen())}><span class="avatar">{(user()?.email?.[0] ?? "U").toUpperCase()}</span></button>
                    <Show when={profileOpen()}><div class="profile-dropdown"><strong>{user()?.email?.split("@")[0]}</strong><span>{user()?.email}</span><small>{isWorkspaceAdmin() ? "Administrator" : "Mitglied"}</small><button onClick={signOut}>Abmelden ↗</button></div></Show>
                  </div>
                </div>
              </header>

              <Show when={message()}><div class="toast" role="status">✓ {message()}</div></Show>
              <Show when={error()}><div class="alert" role="alert"><span>{error()}</span><button onClick={() => setError("")} aria-label="Meldung schließen">×</button></div></Show>
              <Show when={loading()}><div class="loading-line">Daten werden geladen …</div></Show>

              <Show when={page() === "administration" && canAccessAdministration()}>
                <div class="admin-tabs" role="tablist" aria-label="Administration">
                  <button class={{ "admin-tab": true, active: adminTab() === "workspaces" }} role="tab" aria-selected={adminTab() === "workspaces" ? "true" : "false"} onClick={() => setAdminTab("workspaces")}>Workspaces</button>
                  <button class={{ "admin-tab": true, active: adminTab() === "users" }} role="tab" aria-selected={adminTab() === "users" ? "true" : "false"} onClick={() => setAdminTab("users")}>Benutzer <span>{adminUsers().length}</span></button>
                </div>
                <Show when={adminLoading()}><div class="loading-line">Administrationsdaten werden geladen …</div></Show>
                <Show when={adminTab() === "workspaces"}>
                  <section class="section-block">
                    <div class="section-heading"><div><p class="eyebrow">WORKSPACES</p><h2>Workspaces verwalten</h2><p class="muted">Alle Workspaces der LagerApp, unabhängig davon, ob du dort Mitglied bist.</p></div>
                      <button class="button button-primary" onClick={() => { setWorkspaceName(""); setError(""); setModal("workspace"); }}>＋ Workspace anlegen</button></div>
                    <div class="admin-workspace-grid">
                      <For each={adminWorkspaces()}>{(item) => <button class={{ "admin-workspace-card": true, selected: adminWorkspaceId() === item.id }} onClick={() => {
                        setAdminWorkspaceId(item.id); setWorkspaceName(item.name); setMemberUserId("");
                      }}>
                        <span class="location-card-icon">▣</span><strong>{item.name}</strong>
                        <span>{workspaceUsers().filter((member) => member.workspace_id === item.id).length} Benutzer</span>
                        <small>Erstellt am {new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(new Date(item.created_at))}</small>
                      </button>}</For>
                      <Show when={!adminWorkspaces().length && !adminLoading()}><div class="empty-card"><strong>Noch keine Workspaces</strong></div></Show>
                    </div>
                  </section>
                  <Show when={selectedAdminWorkspace()}>
                    <section class="section-block">
                      <div class="section-heading"><div><p class="eyebrow">WORKSPACE-DETAILS</p><h2>{selectedAdminWorkspace()?.name}</h2><p class="muted">Name und Zugriffsrechte für diesen Workspace verwalten.</p></div></div>
                      <div class="admin-panel"><form class="form-stack admin-workspace-form" onSubmit={saveWorkspaceSettings}>
                        <label>Workspace-Name<input value={workspaceName()} onInput={(event) => setWorkspaceName(event.currentTarget.value)} maxlength="120" required /></label>
                        <button class="button button-primary" type="submit" disabled={saving()}>Änderungen speichern</button>
                      </form></div>
                    </section>
                    <section class="section-block">
                      <div class="section-heading"><div><p class="eyebrow">ZUGRIFFE</p><h2>Benutzer zuordnen</h2><p class="muted">Registrierte Konten direkt diesem Workspace zuweisen.</p></div></div>
                      <div class="admin-panel">
                        <form class="admin-add-member" onSubmit={addWorkspaceMember}>
                          <label>Benutzerkonto<select value={memberUserId()} onChange={(event) => setMemberUserId(event.currentTarget.value)} required>
                            <option value="">Benutzer auswählen …</option>
                            <For each={adminUsers().filter((account) => !selectedWorkspaceMembers().some((member) => member.user_id === account.id))}>{(account) => <option value={account.id}>{account.email ?? account.id}</option>}</For>
                          </select></label>
                          <label>Rolle<select value={memberRole()} onChange={(event) => setMemberRole(event.currentTarget.value as "admin" | "member")}><option value="member">Mitglied</option><option value="admin">Administrator</option></select></label>
                          <button class="button button-primary" type="submit" disabled={saving() || !memberUserId()}>Zugriff vergeben</button>
                        </form>
                        <div class="table-card admin-members-table"><table><thead><tr><th>Benutzer</th><th>Rolle</th><th>Aktionen</th></tr></thead><tbody>
                          <For each={selectedWorkspaceMembers()}>{(member) => {
                            const account = adminUsers().find((item) => item.id === member.user_id);
                            return <tr>
                              <td><strong>{account?.email ?? "Konto nicht gefunden"}</strong><small class="sub-cell">{member.user_id}</small></td>
                              <td>{member.role === "owner" ? "Inhaber" : member.role === "admin" ? "Administrator" : "Mitglied"}</td>
                              <td><div class="row-actions">
                                <Show when={member.role !== "owner" && member.user_id !== user()?.id}>
                                  <select aria-label="Mitgliederrolle ändern" value={member.role} disabled={saving()} onChange={(event) => void changeMemberRole(member.user_id, event.currentTarget.value as "admin" | "member")}><option value="member">Mitglied</option><option value="admin">Administrator</option></select>
                                  <button class="text-button" disabled={saving()} onClick={() => void removeWorkspaceMember(member.user_id)}>Entfernen</button>
                                </Show>
                                <Show when={member.user_id === user()?.id}><span class="sub-cell">Dein Konto</span></Show>
                                <Show when={member.role === "owner" && member.user_id !== user()?.id}><span class="sub-cell">Geschützt</span></Show>
                              </div></td>
                            </tr>;
                          }}</For>
                        </tbody></table><Show when={!selectedWorkspaceMembers().length}><div class="table-empty">Diesem Workspace sind noch keine Benutzer zugeordnet.</div></Show></div>
                      </div>
                    </section>
                  </Show>
                </Show>
                <Show when={adminTab() === "users"}>
                  <section class="section-block">
                    <div class="section-heading"><div><p class="eyebrow">BENUTZERKONTEN</p><h2>Registrierte Benutzer</h2><p class="muted">Alle Konten aus Supabase Auth – auch Benutzer, die noch keinem Workspace zugewiesen wurden.</p></div>
                      <button class="button button-secondary" onClick={() => void loadAdminConsole()} disabled={adminLoading() || saving()}>↻ Aktualisieren</button></div>
                    <div class="admin-user-summary">
                      <article><span>Konten gesamt</span><strong>{adminUsers().length}</strong></article>
                      <article><span>Ohne Workspace</span><strong>{adminUsers().filter((account) => !workspaceUsers().some((member) => member.user_id === account.id)).length}</strong></article>
                      <article><span>Gesperrt</span><strong>{adminUsers().filter(userIsBanned).length}</strong></article>
                    </div>
                    <div class="admin-user-toolbar"><input aria-label="Benutzer suchen" value={userSearch()} onInput={(event) => setUserSearch(event.currentTarget.value)} placeholder="E-Mail-Adresse oder Benutzer-ID suchen …" /><span>{filteredAdminUsers().length} von {adminUsers().length} Konten</span></div>
                    <div class="table-card admin-users-table"><table><thead><tr><th>Benutzer</th><th>Registriert</th><th>Letzte Anmeldung</th><th>E-Mail</th><th>Workspaces</th><th>Status</th><th>Aktion</th></tr></thead><tbody>
                      <For each={filteredAdminUsers()}>{(account) => <tr>
                        <td><strong>{account.email ?? "Keine E-Mail"}</strong><small class="sub-cell">{account.id}</small></td>
                        <td>{new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(new Date(account.created_at))}</td>
                        <td>{account.last_sign_in_at ? new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(new Date(account.last_sign_in_at)) : "Noch nie"}</td>
                        <td><span class={account.email_confirmed_at ? "status-pill status-good" : "status-pill status-warning"}>{account.email_confirmed_at ? "Bestätigt" : "Offen"}</span></td>
                        <td class="admin-workspace-names">{userWorkspaceNames(account.id) || "Nicht zugeordnet"}</td>
                        <td><span class={userIsBanned(account) ? "status-pill status-danger" : "status-pill status-good"}>{userIsBanned(account) ? "Gesperrt" : "Aktiv"}</span></td>
                        <td><button class={userIsBanned(account) ? "button button-secondary small" : "button button-danger small"} disabled={saving() || account.id === user()?.id || userIsWorkspaceOwner(account.id)} onClick={() => void toggleUserBan(account)}>{userIsWorkspaceOwner(account.id) ? "Inhaber geschützt" : userIsBanned(account) ? "Entsperren" : "Sperren"}</button></td>
                      </tr>}</For>
                    </tbody></table>
                    <Show when={!filteredAdminUsers().length}><div class="table-empty">{adminUsers().length ? "Keine passenden Benutzer gefunden." : "Noch keine Benutzerkonten vorhanden."}</div></Show></div>
                    <p class="form-hint">Das Sperren verhindert neue Anmeldungen und Token-Erneuerungen. Bereits ausgestellte Zugriffstokens bleiben bis zu ihrem Ablauf gültig. Konten können hier wieder freigeschaltet werden; eine unwiderrufliche Löschung ist bewusst keine Schnellaktion.</p>
                  </section>
                </Show>
              </Show>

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
                  <div class="section-heading"><div><p class="eyebrow">AUFMERKSAM BLEIBEN</p><h2>Läuft bald ab</h2><p class="muted">Chargen mit Ablaufdatum innerhalb der nächsten 30 Tage oder bereits überschritten.</p></div><button class="text-button" onClick={() => { openStock(); setExpiryFilter("soon"); }}>Bestand ansehen →</button></div>
                  <Show when={expiring().length} fallback={<div class="empty-card"><span class="empty-icon">✓</span><strong>Alles im grünen Bereich</strong><p>Aktuell gibt es keine bald ablaufenden oder abgelaufenen Chargen.</p></div>}>
                    <div class="table-card"><table><thead><tr><th>Produkt</th><th>Charge</th><th>Menge</th><th>Ablaufdatum</th><th>Status</th></tr></thead><tbody>
                      <For each={expiring().slice(0, 6)}>{(item) => <tr><td class="product-cell">{product(item.product_id)?.name ?? "Unbekannt"}</td><td>{item.batch_number}</td><td>{location(item.location_id)?.name ?? "–"}</td><td>{quantityLabel(Number(item.quantity), product(item.product_id)?.unit ?? "")}</td><td>{dateLabel(item.expiry_date)}</td><td><ExpiryBadge date={item.expiry_date} /></td></tr>}</For>
                    </tbody></table></div>
                  </Show>
                </section>
                <section class="section-block">
                  <div class="section-heading"><div><p class="eyebrow">SCHNELLZUGRIFF</p><h2>Deine Standorte</h2></div><button class="text-button" onClick={() => setPage("locations")}>Standorte ansehen →</button></div>
                  <div class="location-grid">
                    <For each={activeLocations().slice(0, 3)}>{(item) => <button class="location-card" onClick={() => openStock(item.id)}><span class="location-card-icon">⌖</span><strong>{item.name}</strong><span>{stock().filter((row) => row.location_id === item.id).length} Posten</span><span class="card-arrow">↗</span></button>}</For>
                    <Show when={!activeLocations().length}><div class="empty-card"><strong>Noch keine Standorte</strong><p>Lege deinen ersten Lagerort an.</p><button class="button button-secondary" onClick={() => setModal("location")}>Standort anlegen</button></div></Show>
                  </div>
                </section>
              </Show>

              <Show when={page() === "locations"}>
                <section class="section-block">
                  <div class="section-heading"><div><p class="eyebrow">LAGERSTRUKTUR</p><h2>Standorte</h2><p class="muted">Flache Standortliste – ohne verschachtelte Gebäude- oder Regalstruktur.</p></div><button class="button button-primary" onClick={() => setModal("location")}>＋ Standort anlegen</button></div>
                  <div class="location-grid">
                    <For each={locations()}>{(item) => <article class={{ "location-card": true, archived: !item.is_active }}>
                      <span class="location-card-icon">⌖</span><strong>{item.name}</strong><span class="location-stock-count">{stock().filter((row) => row.location_id === item.id).length} Posten</span>
                      <Show when={item.is_active}><button class="button button-secondary small" onClick={() => openStock(item.id)}>Bestand öffnen →</button></Show>
                      <Show when={!item.is_active}><span class="status-pill status-muted">Inaktiv</span></Show>
                    </article>}</For>
                    <Show when={!locations().length}><div class="empty-card"><strong>Hier ist noch Platz.</strong><p>Erstelle deinen ersten Standort, um Bestände einzulagern.</p><button class="button button-primary" onClick={() => setModal("location")}>Standort anlegen</button></div></Show>
                  </div>
                </section>
              </Show>

              <Show when={page() === "stock"}>
                <section class="section-block">
                  <div class="stock-toolbar">
                    <div class="stock-actions"><button class="button button-primary" onClick={openStockEntry}>＋ Produkt hinzufügen</button><button class="button button-secondary" disabled={saving() || stockForLocation().length === 0} onClick={openBulkRemoval}>Sammelentnahme</button><button class="button button-secondary" onClick={openRefill} disabled={refillCandidates().length === 0 || saving()}>Auffüllen</button></div>
                    <div class="stock-filters">
                      <select aria-label="Standort auswählen" value={selectedLocation()} onChange={(event) => { setSelectedLocation(event.currentTarget.value); setSelectedRows([]); }}><For each={activeLocations()}>{(item) => <option value={item.id}>{item.name}</option>}</For></select>
                      <input aria-label="Bestand durchsuchen" value={search()} onInput={(event) => setSearch(event.currentTarget.value)} placeholder="Produkt oder Charge suchen …" />
                    </div>
                  </div>
                  <div class="filter-tabs" role="group" aria-label="Ablauffilter">
                    <For each={[["all","Alle Chargen"],["soon","Läuft bald ab"],["expired","Abgelaufen"],["none","Ohne Ablaufdatum"]] as [ExpiryFilter,string][]}>{([id,label]) => <button class={{ "filter-tab": true, active: expiryFilter() === id }} onClick={() => setExpiryFilter(id)}>{label}</button>}</For>
                  </div>
                  <div class="table-card stock-table"><table><thead><tr><th>Produkt</th><th>Charge</th><th>Menge</th><th>Ablaufdatum</th><th>Status</th><th>Aktionen</th></tr></thead><tbody>
                    <For each={filteredStock()}>{(item) => <tr><td class="product-cell">{product(item.product_id)?.name ?? "Unbekannt"}</td><td>{item.batch_number}</td><td class="quantity-cell">{quantityLabel(Number(item.quantity), product(item.product_id)?.unit ?? "")}</td><td>{dateLabel(item.expiry_date)}</td><td><ExpiryBadge date={item.expiry_date} /></td><td><div class="row-actions"><button class="text-button" onClick={() => openStockOperation(item, "remove")}>Entnehmen</button><button class="text-button" onClick={() => openStockOperation(item, "transfer")}>Umlagern</button></div></td></tr>}</For>
                    </tbody></table><Show when={!filteredStock().length}><div class="table-empty">Keine passenden Bestandspositionen gefunden.</div></Show></div>
                </section>
              </Show>

              <Show when={page() === "movements"}>
                <section class="section-block">
                  <div class="section-heading"><div><p class="eyebrow">NACHVOLLZIEHBARKEIT</p><h2>Bewegungshistorie</h2><p class="muted">Unveränderliche Historie der Einlagerungen, Entnahmen und Umlagerungen.</p></div></div>
                  <div class="table-card"><table><thead><tr><th>Vorgang</th><th>Produkt / Charge</th><th>Von</th><th>Nach</th><th>Menge</th><th>Benutzer</th><th>Zeitpunkt</th></tr></thead><tbody>
                    <For each={movements()}>{(item) => <tr><td><span class={{ "movement-type": true, receipt: item.movement_type === "receipt", transfer: item.movement_type === "transfer", removal: item.movement_type === "removal" }}>{movementLabel(item.movement_type)}</span></td><td><strong>{product(item.product_id)?.name ?? "Produkt archiviert"}</strong><small class="sub-cell">{item.batch_number}</small></td><td>{location(item.from_location_id)?.name ?? "–"}</td><td>{location(item.to_location_id)?.name ?? "–"}</td><td>{quantityLabel(Number(item.quantity), item.unit)}</td><td><span class="actor-id" title={item.actor_user_id}>{item.actor_user_id.slice(0, 8)}…</span></td><td>{new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(new Date(item.created_at))}</td></tr>}</For>
                  </tbody></table><Show when={!movements().length}><div class="table-empty">Noch keine Bewegungen vorhanden.</div></Show></div>
                </section>
              </Show>
            </main>

            <nav class={{ "mobile-nav": true, "admin-visible": canAccessAdministration() }} aria-label="Mobile Navigation">
              <For each={nav}>{(item) => <button class={{ active: page() === item.id }} onClick={() => { if (item.id === "stock") openStock(); else { setPage(item.id); setSelectedRows([]); } }}><span>{item.icon}</span><small>{item.label}</small></button>}</For>
              <Show when={canAccessAdministration()}><button class={{ active: page() === "administration" }} onClick={() => { setPage("administration"); setAdminTab("workspaces"); void loadAdminConsole(); }}><span>⚙</span><small>Admin</small></button></Show>
            </nav>
          </div>

          <Show when={modal()}>
            <div class="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) { setModal(""); setError(""); } }}>
              <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
                <div class="modal-heading"><div><p class="eyebrow">LAGERAPP</p><h2 id="modal-title">{modal() === "location" ? "Standort anlegen" : modal() === "stock" ? "Produkt hinzufügen" : modal() === "remove" ? "Bestand entnehmen" : modal() === "transfer" ? "Bestand umlagern" : modal() === "bulk-remove" ? "Sammelentnahme" : modal() === "refill" ? "Auffüllen" : "Test-Workspace anlegen"}</h2></div><button class="icon-button" onClick={() => { setModal(""); setError(""); }} aria-label="Dialog schließen">×</button></div>
                <Show when={modal() === "workspace"}>
                  <form class="form-stack" onSubmit={createWorkspace}>
                    <p class="form-hint">Nur Administratoren können zusätzliche Workspaces anlegen. Ein separater Test-Workspace bleibt von deinem regulären Lager getrennt.</p>
                    <label>Workspace-Name<input name="workspace_name" value={workspaceName()} onInput={(event) => setWorkspaceName(event.currentTarget.value)} required maxlength="120" placeholder="z. B. Test-Lager" /></label>
                    <button class="button button-primary full" disabled={saving()}>{saving() ? "Wird erstellt …" : "Workspace erstellen"}</button>
                  </form>
                </Show>
                <Show when={modal() === "location"}>
                  <form class="form-stack" onSubmit={saveLocation}><label>Standortname<input name="name" required maxlength="120" placeholder="z. B. Halle A" /></label><button class="button button-primary full" disabled={saving()}>{saving() ? "Wird gespeichert …" : "Standort speichern"}</button></form>
                </Show>
                <Show when={modal() === "stock"}>
                  <Show when={activeLocations().length > 0} fallback={<div class="inline-empty"><p>Zum Einlagern benötigst du mindestens einen aktiven Standort.</p><div class="inline-actions"><button class="button button-secondary" onClick={() => setModal("location")}>Standort anlegen</button></div></div>}>
                    <form class="form-stack" onSubmit={saveStock}>
                      <label>Standort<input value={location(selectedLocation())?.name ?? "Kein aktiver Standort"} readonly /></label><input type="hidden" name="location_id" value={selectedLocation()} />
                      <label>Produkt<select name="product_id" required value={newProductMode() ? "__new__" : (selectedProductId() || activeProducts()[0]?.id || "__new__")} onChange={(event) => { const value = event.currentTarget.value; const creating = value === "__new__"; setSelectedProductId(creating ? "" : value); setNewProductMode(creating); setNewProductRequestId(creating ? crypto.randomUUID() : ""); }}>
                        <For each={activeProducts()}>{(item) => <option value={item.id}>{item.name} · {item.unit}</option>}</For>
                        <option value="__new__">＋ Neues Produkt anlegen</option>
                      </select></label>
                      <Show when={newProductMode()}>
                        <div class="new-product-fields">
                          <p class="form-hint">Neues Produkt – die Angaben werden gespeichert und direkt für diese Einlagerung verwendet.</p>
                          <label>Produktname<input name="new_product_name" required maxlength="180" placeholder="z. B. Infusionslösung" /></label>
                          <label>Einheit<input name="new_product_unit" required maxlength="24" placeholder="Stück, Packung, kg, Liter …" /></label>
                          <label>Hersteller <span class="optional">(optional)</span><input name="new_product_manufacturer" maxlength="180" /></label>
                          <label>Beschreibung <span class="optional">(optional)</span><textarea name="new_product_description" rows="2" maxlength="4000" /></label>
                        </div>
                      </Show>
                      <label>Chargennummer<input name="batch_number" required maxlength="120" placeholder="Charge / LOT" /></label>
                      <div class="form-grid"><label>Menge<input name="quantity" type="number" min="0.001" step="0.001" required placeholder="0,000" /></label><label>Ablaufdatum <span class="optional">(optional)</span><input name="expiry_date" type="date" min="1900-01-01" /></label></div>
                      <p class="form-hint">Gleiche Produkt-/Chargen-/Ablaufdatum-Identitäten am selben Standort werden automatisch zusammengeführt.</p>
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
                <Show when={modal() === "bulk-remove"}>
                  <form class="form-stack" onSubmit={submitBulkRemoval}>
                    <p class="form-hint">Suche nach Produkt oder Charge und wähle mehrere Positionen mit den gewünschten Mengen aus.</p>
                    <input aria-label="Positionen suchen" value={bulkSearch()} onInput={(event) => setBulkSearch(event.currentTarget.value)} placeholder="Produkt oder Charge suchen …" />
                    <div class="operation-list"><For each={stockForLocation().filter((item) => selectedRows().includes(item.id) || !bulkSearch().trim() || (product(item.product_id)?.name ?? "").toLocaleLowerCase("de").includes(bulkSearch().trim().toLocaleLowerCase("de")) || item.batch_number.toLocaleLowerCase("de").includes(bulkSearch().trim().toLocaleLowerCase("de")))}>{(item) =>
                      <div class="operation-row"><label class="operation-select"><input type="checkbox" checked={selectedRows().includes(item.id)} onChange={(event) => setSelectedRows(event.currentTarget.checked ? [...selectedRows(), item.id] : selectedRows().filter((id) => id !== item.id))} /><span class="operation-copy"><strong>{product(item.product_id)?.name ?? "Unbekannt"}</strong><span>{item.batch_number} · verfügbar {quantityLabel(Number(item.quantity), product(item.product_id)?.unit ?? "")}</span></span></label>
                        <label class="operation-quantity">Menge<input name={`quantity_${item.id}`} type="number" min="0.001" max={Math.max(Number(item.quantity), bulkRemovalRequests()[item.id]?.quantity ?? 0)} step="0.001" value={bulkRemovalRequests()[item.id]?.quantity ?? item.quantity} required disabled={!selectedRows().includes(item.id)} /></label>
                      </div>
                    }</For></div>
                    <button class="button button-danger full" disabled={saving()}>{saving() ? "Wird gebucht …" : "Entnahmen buchen"}</button>
                  </form>
                </Show>
                <Show when={modal() === "refill"}>
                  <form class="form-stack" onSubmit={submitRefill}>
                    <div class="selected-stock"><strong>Zielstandort: {location(selectedLocation())?.name ?? "–"}</strong><span>Wähle Positionen aus anderen Standorten aus, die hierher übernommen werden sollen.</span></div>
                    <Show when={refillCandidates().length > 0} fallback={<p class="table-empty">An anderen aktiven Standorten ist kein Bestand zum Auffüllen vorhanden.</p>}>
                      <div class="operation-list"><For each={refillCandidates()}>{(item) =>
                        <div class="operation-row"><label class="operation-select"><input type="checkbox" checked={selectedRefillRows().includes(item.id)} onChange={(event) => setSelectedRefillRows(event.currentTarget.checked ? [...selectedRefillRows(), item.id] : selectedRefillRows().filter((id) => id !== item.id))} /><span class="operation-copy"><strong>{product(item.product_id)?.name ?? "Unbekannt"}</strong><span>{item.batch_number} · {location(item.location_id)?.name} · verfügbar {quantityLabel(Number(item.quantity), product(item.product_id)?.unit ?? "")}</span></span></label>
                          <label class="operation-quantity">Menge<input name={`quantity_${item.id}`} type="number" min="0.001" max={Math.max(Number(item.quantity), refillRequests()[item.id]?.quantity ?? 0)} step="0.001" value={refillRequests()[item.id]?.quantity ?? item.quantity} required disabled={!selectedRefillRows().includes(item.id)} /></label>
                        </div>
                      }</For></div>
                    </Show>
                    <button class="button button-primary full" disabled={saving() || !selectedRefillRows().length}>{saving() ? "Wird aufgefüllt …" : "Auffüllen buchen"}</button>
                  </form>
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
  return <span class={{ "status-pill": true, "status-good": state === "valid", "status-warning": state === "soon", "status-danger": state === "expired", "status-muted": state === "none" }}>
    {state === "valid" ? "Gültig" : state === "soon" ? "Läuft bald ab" : state === "expired" ? "Abgelaufen" : "Ohne Datum"}
  </span>;
}