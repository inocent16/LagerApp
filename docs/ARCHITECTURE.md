# LagerApp – Architektur

Stand: 2026-12-11.

## Stack
- SolidJS 2.x als clientseitige Single-Page-App
- Vite 8
- Progressive Web App mit `vite-plugin-pwa`
- TypeScript
- Supabase PostgreSQL, Auth und Data API
- `@supabase/supabase-js` direkt im Browser
- Zod, Vitest, Playwright und Supabase CLI

**Kein SSR, kein eigener App-Server, keine eigenen API-Routen und keine Server-Funktionen.** Das Frontend wird als statische Website über HTTPS ausgeliefert. Die App auf dem Gerät kommuniziert direkt mit Supabase.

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
- Auth-Sitzung bleibt im Browser-Speicher; automatische Token-Erneuerung. XSS-Schutz ist deshalb besonders wichtig.
- RLS auf allen exponierten Tabellen und strikte Workspace-Mitgliedschaftsprüfung.
- Kritische Mengenoperationen ausschließlich über vorhandene PostgreSQL-RPCs (`add_stock`, `remove_stock`, `transfer_stock`).
- Workspace-Erstellung über `create_workspace`.
- Keine Autorisierung anhand user_metadata.

## Browser- und Transport-Schutz
- CSP ist als HTTP-Antwortheader vorgesehen: keine Inline-Skripte, keine Inline-Styles, keine Plugins/Objekte, keine fremden Frames.
- `vite-plugin-pwa` nutzt ein externes, verzögertes Service-Worker-Registrierungsskript, damit `script-src 'self'` ohne `unsafe-inline` möglich ist.
- Die CSP erlaubt Netzwerkverbindungen nur zum eigenen Origin und zum konkreten Supabase-Projekt (HTTPS und WSS).
- Zusätzliche Header: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` und HSTS.
- `public/_headers` wird von Netlify und Cloudflare Pages ausgewertet. Bei einem anderen Hosting-Anbieter müssen dieselben Header in dessen Hosting-Konfiguration gesetzt werden.
- HSTS nur über HTTPS ausliefern; Produktivhosting muss TLS erzwingen.
- Keine Verwendung von `innerHTML`, `dangerouslySetInnerHTML` oder dynamischem Skript-Code. Nutzereingaben künftig als Text rendern und serverseitig validieren.

## Datenmodell
Workspaces und Mitglieder bilden die Mandantentrennung. Standorte sind flach und gehören einem Workspace. Produkte gehören ebenfalls einem Workspace. Ein Materialposten gehört genau einem Standort und Produkt und wird über Produkt, Charge und optionales Ablaufdatum identifiziert. Bewegungen sind unveränderliche Snapshots.

## Bestandsoperationen
- Zugang über `add_stock`: validiert Mitgliedschaft und Stammdaten, führt identische Posten atomar zusammen und protokolliert receipt.
- Entnahme über `remove_stock`: sperrt Quellposten, validiert Menge, entfernt leere Posten und protokolliert removal.
- Umlagerung über `transfer_stock`: bucht Quelle/Ziel atomar und protokolliert transfer.
- Direkte Client-Schreibzugriffe auf Bestandsmengen und Bewegungshistorie sind nicht vorgesehen.

## Mandantentrennung / RLS
- RLS auf allen exponierten Tabellen.
- Workspace-Mitgliedschaft und erforderliche Rolle in jeder Policy prüfen.
- V0.1: alle Mitglieder pflegen Standorte/Produkte und buchen Bestand; Owner/Admin verwalten Workspace-Stammdaten und Mitgliedschaften.
- TO authenticated allein ist keine ausreichende Autorisierung.
- UPDATE-Policies benötigen USING und WITH CHECK.
- Data-API-Grants getrennt von RLS prüfen.

Bestehende Datenbanktabellen, RPCs und Migrationen bleiben in diesem Frontend-Schritt unverändert.
