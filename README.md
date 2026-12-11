# LagerApp

Mobile-first Bestands- und Chargenverwaltung als installierbare Progressive Web App (PWA).

## Architektur

- Solid 2 + Vite: clientseitige App, kein SSR und kein eigener Anwendungsserver.
- PWA: installierbar auf Android und iPhone über den Browser.
- Supabase: direkte Verbindung vom Gerät über `@supabase/supabase-js`.
- Auth: E-Mail/Passwort-Registrierung, E-Mail-Bestätigung und Anmeldung; Sitzung bleibt im Browser erhalten.
- Workspaces: Mitgliedschaften werden aus Supabase geladen; neue Workspaces entstehen über die abgesicherte `create_workspace`-RPC.
- Sicherheit: Publishable Key im Client, Autorisierung ausschließlich über Datenbank-RLS und RPCs.
- TypeScript-Datenbanktypen werden aus dem Supabase-Projekt generiert.

**Es gibt keine eigenen API-Routen, Server-Funktionen oder Service-Role-Schlüssel in der App.** Das statische Frontend wird lediglich über HTTPS ausgeliefert; alle Anwendungsdaten gehen direkt an Supabase.

## Voraussetzungen

- Node.js 24 oder neuer (`.nvmrc` ist auf 24 gesetzt).
- npm (wird mit Node.js installiert).
- Zugriff auf das Supabase-Projekt **LagerApp**.

Version prüfen:

```bash
node --version
npm --version
```

## Lokal starten

1. Repository klonen und in den Projektordner wechseln:

   ```bash
   git clone --branch feat/frontend-scaffold https://github.com/inocent16/LagerApp.git
   cd LagerApp
   ```

2. Abhängigkeiten installieren:

   ```bash
   npm install
   ```

   Beim ersten Installieren erzeugt npm die Datei `package-lock.json`. Diese Datei anschließend mit committen, damit Installationen reproduzierbar bleiben.

3. Umgebungsdatei anlegen:

   macOS / Linux / Git Bash:
   ```bash
   cp .env.example .env
   ```

   Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```

4. Die Datei `.env.example` enthält bereits die Projekt-URL und den aktiven Publishable Key des Supabase-Projekts **LagerApp**. Kopiere beide Werte unverändert in `.env`. Falls du ein bestehendes `.env` aus einem älteren Stand hast, aktualisiere es manuell; `cp` / `Copy-Item` überschreibt eine vorhandene Datei nicht automatisch.
   - `VITE_SUPABASE_URL`: `https://aknjbehvsmpxhlxrpkvm.supabase.co`.
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: aktiver `sb_publishable_…`-Key aus `.env.example`. Dieser Key ist ausdrücklich für Browser-Apps vorgesehen; niemals einen Secret-/Service-Role-Key verwenden.

5. Entwicklungsserver starten:

   ```bash
   npm run dev
   ```

6. Im Browser öffnen: **http://localhost:3000**

Die App zeigt bei fehlender oder fehlerhafter Supabase-Konfiguration eine konkrete Meldung. Nach Änderungen an `.env` den Vite-Server neu starten. Port 3000 ist absichtlich fest; ist er belegt, den belegenden Prozess beenden, statt unbemerkt auf einen anderen Port auszuweichen.

## Prüfungen

Alle lokalen Prüfungen in einem Schritt:

```bash
npm run check
```

Einzeln:

```bash
npm run typecheck
npm test
npm run lint
npm run build
```

`npm test` ist derzeit so konfiguriert, dass das Fehlen noch nicht geschriebener Frontend-Tests den Start nicht blockiert. Das ist kein Nachweis fachlicher Testabdeckung.

## Supabase Auth einrichten

Im Supabase-Dashboard unter **Authentication → URL Configuration**:
1. `http://localhost:3000` zur Redirect-Allowlist hinzufügen.
2. Falls du über die IP arbeitest, zusätzlich `http://127.0.0.1:3000` hinzufügen.
3. Die spätere HTTPS-Adresse der veröffentlichten PWA ebenfalls hinzufügen.
4. Die Site URL auf die primäre PWA-Adresse setzen.

E-Mail/Passwort ist der erste aktivierte Anmeldeweg. Bei aktivierter E-Mail-Bestätigung zeigt die App nach der Registrierung eine Bestätigungsmeldung. Der Bestätigungslink leitet zur aktuellen App-Origin zurück.

## PWA

Die Produktionsversion muss über HTTPS ausgeliefert werden. Service Worker cachen nur die App-Dateien; Supabase-API-Antworten und Auth-Daten werden nicht in den Cache aufgenommen. Auf Mobilgeräten im Browser „Zum Home-Bildschirm“ / „Installieren“ verwenden.

## Sicherheit beim Hosting

Die Datei `public/_headers` enthält CSP, HSTS, Frame-Schutz, Referrer- und Permissions-Policy sowie `nosniff`. Sie wird von Netlify und Cloudflare Pages berücksichtigt. Bei anderen Hostern dieselben Header über deren Hosting-Konfiguration setzen und prüfen, dass sie tatsächlich als HTTP-Antwortheader ausgeliefert werden. Die CSP ist auf das aktuelle Supabase-Projekt begrenzt; bei Projektwechsel muss die Supabase-Origin dort angepasst werden.

Die Auth-Sitzung liegt im Browser-Speicher. Deshalb bleiben XSS-Vermeidung, sichere Abhängigkeiten und Eingabevalidierung besonders wichtig. Nutzereingaben künftig nur als Text rendern, niemals unkontrolliert als HTML.

## Fachliche Grundlage

**Standort → Materialposten.** Chargen sind Eigenschaften standortgebundener Materialposten, keine globalen bestandsführenden Datensätze.

Verbindliche Details: [DEVNOTES](docs/DEVNOTES.md), [ARCHITECTURE](docs/ARCHITECTURE.md), [ROADMAP](docs/ROADMAP.md), [DECISIONS](docs/DECISIONS.md).
