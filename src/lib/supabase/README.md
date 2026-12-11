# Supabase – Browser-Verbindung

LagerApp ist eine reine Client-App (PWA). Der Supabase-Client wird ausschließlich im Browser/auf dem Handy initialisiert.

- Paket: `@supabase/supabase-js`
- Auth-Sitzung: persistiert im Browser-Speicher; automatische Token-Erneuerung.
- Schlüssel: ausschließlich Publishable Key (`sb_publishable_...`).
- Sicherheit: Workspace-Mitgliedschaften und RLS in PostgreSQL; keine Service-Role-Schlüssel.
- Datenbanktypen: `database.types.ts`, direkt aus dem verbundenen Projekt generiert.

Es gibt absichtlich keinen SSR-Client, keine eigenen API-Endpunkte und keinen App-Server.
