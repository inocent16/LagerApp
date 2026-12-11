# LagerApp – Architektur

Stand: 2026-12-11.

## Stack
- SolidJS 2.x als clientseitige Single-Page-App
- Vite 8 und PWA mit `vite-plugin-pwa`
- TypeScript und `@supabase/supabase-js` direkt im Browser
- Supabase PostgreSQL, Auth und Data API
- Vitest und Supabase CLI für Prüfungen

**Kein SSR, kein eigener App-Server, keine eigenen API-Routen und keine Server-Funktionen.** Das Frontend wird als statische Website über HTTPS ausgeliefert. Die App auf dem Gerät kommuniziert direkt mit Supabase.

## Authentifizierung und Workspace
- E-Mail-/Passwort-Registrierung und Anmeldung über Supabase Auth.
- Die E-Mail-Bestätigung wird über die aktuelle App-Origin zurückgeleitet; diese Origin muss in der Supabase Redirect-Allowlist stehen.
- Sitzungsstatus über `onAuthStateChange`; der Callback bleibt synchron und startet Datenabrufe erst nach Rückkehr aus dem Callback.
- Workspaces werden über Mitgliedschaften geladen. RLS bleibt maßgebliche Zugriffskontrolle.
- Workspace-Erstellung ausschließlich über `create_workspace(p_name)`. Die Datenbankfunktion nimmt den eingeloggten Benutzer aus `auth.uid()` und macht ihn zum Owner; die App kann keinen fremden Owner angeben.
- Keine Workspace- oder Rollenautorisierung über editierbare `user_metadata`.

## PWA und Offline-Verhalten
- Installierbar auf Android und iOS über den Browser.
- Service Worker cached nur statische App-Dateien.
- Keine Cache-Regeln für Supabase-API-Antworten, Auth-Tokens oder private Nutzerdaten.
- Datenänderungen benötigen eine Online-Verbindung; Offline-Schreibwarteschlange ist nicht Bestandteil von V0.1.
- Kamerazugriff/Barcode-Scanning folgt später mit browsergestützten APIs und gerätespezifischen Fallbacks.

## Supabase Client und Sicherheit
- Ein Browser-Client aus `@supabase/supabase-js`.
- `VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_KEY` sind öffentliche Build-Konfiguration.
- Publishable Key ist kein Geheimnis. Niemals `service_role` oder `sb_secret_...` in den Client einbauen.
- Auth-Sitzung bleibt im Browser-Speicher; XSS-Schutz ist deshalb besonders wichtig.
- RLS auf allen exponierten Tabellen und strikte Workspace-Mitgliedschaftsprüfung.
- Kritische Mengenoperationen ausschließlich über vorhandene PostgreSQL-RPCs (`add_stock`, `remove_stock`, `transfer_stock`).
- Workspace-Erstellung über die abgesicherte `create_workspace`-RPC.

## Browser- und Transport-Schutz
- CSP ist als HTTP-Antwortheader vorgesehen: keine Inline-Skripte, keine Inline-Styles, keine Plugins/Objekte, keine fremden Frames.
- PWA-Registrierung nutzt ein externes, verzögertes Skript.
- Netzwerkverbindungen sind auf den eigenen Origin und das konkrete Supabase-Projekt begrenzt.
- Zusätzliche Header: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` und HSTS.
- `public/_headers` wird von Netlify und Cloudflare Pages ausgewertet. Bei anderen Hostern müssen dieselben Header in deren Konfiguration gesetzt werden.
- HSTS nur über HTTPS ausliefern; Produktivhosting muss TLS erzwingen.
- Keine Verwendung von `innerHTML`, `dangerouslySetInnerHTML` oder dynamischem Skript-Code. Nutzereingaben als Text rendern.

## Datenmodell und Bestandsoperationen
Workspaces und Mitglieder bilden die Mandantentrennung. Standorte sind flach und gehören einem Workspace. Produkte gehören ebenfalls einem Workspace. Ein Materialposten gehört genau einem Standort und Produkt und wird über Produkt, Charge und optionales Ablaufdatum identifiziert. Bewegungen sind unveränderliche Snapshots.

- Zugang über `add_stock`
- Entnahme über `remove_stock`
- Umlagerung über `transfer_stock`

Direkte Client-Schreibzugriffe auf Bestandsmengen und Bewegungshistorie sind nicht vorgesehen. Alle Tabellen im exponierten Schema benötigen RLS; Workspace-Mitgliedschaft muss in Policies geprüft werden.
