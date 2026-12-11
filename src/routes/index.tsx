import { Title } from "@solidjs/meta";

export default function Home() {
  return (
    <main class="page-shell">
      <div class="brand-mark" aria-hidden="true">L</div>
      <p class="eyebrow">BESTANDSVERWALTUNG</p>
      <h1>LagerApp</h1>
      <p class="intro">
        Das Fundament steht. Als Nächstes verbinden wir Authentifizierung
        und Workspace-Verwaltung.
      </p>
      <div class="status-card">
        <span class="status-dot" />
        <span>App-Grundgerüst erfolgreich gestartet</span>
      </div>
      <p class="footnote">Standortorientiert. Übersichtlich. Sicher.</p>
      <Title>LagerApp – Bestandsverwaltung</Title>
    </main>
  );
}
