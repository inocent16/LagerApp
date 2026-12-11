# LagerApp

Mobile-first Bestands- und Chargenverwaltung als installierbare Progressive Web App (PWA).

## Architektur

- Solid 2 + Vite: clientseitige App, kein SSR und kein eigener Anwendungsserver.
- PWA: installierbar auf Android und iPhone über den Browser.
- Supabase: direkte Verbindung vom Gerät über `@supabase/supabase-js`.
- Auth: persistente Browser-Sitzung und automatische Token-Erneuerung.
- Sicherheit: Publishable Key im Client, Autorisierung ausschließlich über Datenbank-RLS und RPCs.
- TypeScript-Datenbanktypen werden aus dem Supabase-Projekt generiert.

**Es gibt keine eigenen API-Routen, Server-Funktionen oder Service-Role-Schlüssel in der App.** Das statische Frontend wird lediglich über HTTPS ausgeliefert; alle Anwendungsdaten gehen direkt an Supabase.

## Lokal starten

Voraussetzung: Node.js 24 oder neuer.

```bash
npm install
cp .env.example .env
# VITE_SUPABASE_URL und VITE_SUPABASE_PUBLISHABLE_KEY eintragen
npm run dev
```

Build und Prüfung: `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`.

## PWA

Die Produktionsversion muss über HTTPS ausgeliefert werden. Service Worker cachen nur die App-Dateien; Supabase-API-Antworten und Auth-Daten werden nicht in den Cache aufgenommen. Auf Mobilgeräten im Browser „Zum Home-Bildschirm“ / „Installieren“ verwenden.

## Sicherheit beim Hosting

Die Datei `public/_headers` enthält CSP, HSTS, Frame-Schutz, Referrer- und Permissions-Policy sowie `nosniff`. Sie wird von Netlify und Cloudflare Pages beim Deployment berücksichtigt. Bei anderen Hostern dieselben Header über deren Hosting-Konfiguration setzen und prüfen, dass sie tatsächlich als HTTP-Antwortheader ausgeliefert werden. Die CSP ist auf das aktuelle Supabase-Projekt begrenzt; bei Projektwechsel muss die Supabase-Origin dort angepasst werden.

Die Auth-Sitzung liegt im Browser-Speicher. Deshalb bleiben XSS-Vermeidung, sichere Abhängigkeiten und Eingabevalidierung besonders wichtig. Nutzereingaben künftig nur als Text rendern, niemals unkontrolliert als HTML.

## Fachliche Grundlage

**Standort → Materialposten.** Chargen sind Eigenschaften standortgebundener Materialposten, keine globalen bestandsführenden Datensätze.

Verbindliche Details: [DEVNOTES](docs/DEVNOTES.md), [ARCHITECTURE](docs/ARCHITECTURE.md), [ROADMAP](docs/ROADMAP.md), [DECISIONS](docs/DECISIONS.md).
