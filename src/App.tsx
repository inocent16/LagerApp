import { isSupabaseConfigured } from "./lib/supabase/client";

export default function App() {
  return (
    <main class="app-shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-mark" aria-hidden="true">L</span>
          <span>LagerApp</span>
        </div>
        <span class="topbar-label">MOBILE INVENTORY</span>
      </header>

      <section class="welcome">
        <p class="eyebrow">BESTAND. EINFACH. IM GRIFF.</p>
        <h1>Dein Lager.<br /><span>Immer dabei.</span></h1>
        <p class="intro">
          Standorte, Produkte, Chargen und Bestände – übersichtlich an einem Ort.
        </p>
        <div class="connection-card" role="status">
          <span class={isSupabaseConfigured ? "status-dot connected" : "status-dot"} />
          <div>
            <strong>{isSupabaseConfigured ? "Supabase konfiguriert" : "Supabase-Konfiguration fehlt"}</strong>
            <p>
              {isSupabaseConfigured
                ? "Die App kann direkt und sicher mit deinem Supabase-Projekt kommunizieren."
                : "Hinterlege URL und Publishable Key in deiner lokalen .env-Datei."}
            </p>
          </div>
        </div>
      </section>

      <nav class="quick-actions" aria-label="App-Bereiche">
        <div class="quick-action"><span>01</span><strong>Standorte</strong><small>Deine Lagerplätze</small></div>
        <div class="quick-action"><span>02</span><strong>Produkte</strong><small>Dein Sortiment</small></div>
        <div class="quick-action"><span>03</span><strong>Bestand</strong><small>Mengen & Chargen</small></div>
      </nav>

      <footer class="app-footer">LagerApp · Mobile first · Supabase</footer>
    </main>
  );
}
