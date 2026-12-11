# LagerApp – Architektur

Stand: 2026-12-09. Zielarchitektur beschlossen; konkrete Paketversionen und APIs vor Scaffold gegen aktuelle offizielle Releases prüfen.

## Stack
- SolidJS 2.x
- Solid Start-Mode auf Vite für Fullstack/SSR
- Offizieller Solid Router 2.x
- TypeScript
- Supabase PostgreSQL und Supabase Auth
- Server-Funktionen mit gekapselter Supabase-SSR-Integration über @supabase/ssr
- Zod, Vitest, Playwright und pgTAP/Supabase CLI

TanStack Start wird nicht als Solid-2-Framework vorausgesetzt. TanStack Query wird in V0.1 nicht zusätzlich eingeführt; asynchrone Datenzugriffe sollen zunächst über Solid-Start-/Router-Mechanismen laufen. Konkrete Release-Kompatibilität vor Scaffold prüfen, Paketversionen pinnen und Lockfile committen.

## Datenmodell

### workspaces
- id UUID PK
- name TEXT NOT NULL
- created_at TIMESTAMPTZ

### workspace_members
- workspace_id UUID
- user_id UUID (auth.users)
- role TEXT (owner/admin/member)
- created_at TIMESTAMPTZ
- PK (workspace_id, user_id)

### locations
- id UUID PK
- workspace_id UUID
- name TEXT NOT NULL
- code TEXT NULL
- is_active BOOLEAN NOT NULL DEFAULT true
- created_at, updated_at
- Flach, ohne Parent-Feld.

### products
- id UUID PK
- workspace_id UUID
- name TEXT NOT NULL
- manufacturer TEXT NULL
- description TEXT NULL
- unit TEXT NOT NULL
- created_at, updated_at

### stock_items
- id UUID PK
- workspace_id UUID
- location_id UUID
- product_id UUID
- batch_number TEXT NOT NULL
- expiry_date DATE NULL
- quantity NUMERIC(14,3) NOT NULL CHECK (quantity > 0)
- created_at, updated_at

Location und Product müssen zum selben Workspace gehören. Dies mit zusammengesetzten Unique-/Foreign-Key-Constraints oder gleichwertiger Datenbankintegrität sicherstellen.

Identitätsconstraint:
UNIQUE NULLS NOT DISTINCT (workspace_id, location_id, product_id, batch_number, expiry_date)

NULL-Ablaufdaten gelten für Eindeutigkeit als gleich. NULL bleibt von einem konkreten Datum verschieden. PostgreSQL-Unterstützung vor Migration prüfen.

### stock_movements
Unveränderliche Bewegungshistorie:
- id UUID PK
- workspace_id UUID
- movement_type TEXT ('receipt', 'transfer' oder 'removal')
- product_id UUID
- source_stock_item_id UUID NULL (bei Transfer und Entnahme; Quellposten kann danach gelöscht sein)
- batch_number TEXT NOT NULL
- expiry_date DATE NULL
- from_location_id UUID NULL (bei receipt NULL)
- to_location_id UUID NULL (bei Entnahme NULL)
- quantity NUMERIC(14,3) CHECK (quantity > 0)
- unit TEXT (Snapshot)
- actor_user_id UUID
- idempotency_key UUID
- note TEXT NULL
- created_at TIMESTAMPTZ

Historische Daten sind Snapshot-Daten. Fremdschlüssel auf Produkt und Standorte sichern Workspace-Konsistenz; Stammdaten werden archiviert statt gelöscht. Der Quellposten selbst erhält bewusst keinen FK, weil ein vollständig geleerter Quellposten entfernt wird.

## Bestandszugang
Neue Bestände werden ausschließlich über `add_stock` angelegt:
- Benutzer und Workspace-Mitgliedschaft validieren.
- Standort und Produkt im Workspace sowie aktiv prüfen.
- Identität per Advisory Lock serialisieren.
- Per UNIQUE-Constraint atomar einfügen oder identischen Posten mengenmäßig erhöhen.
- Zugang als unveränderliche `receipt`-Bewegung protokollieren.
- Request-Idempotenz über Workspace, Benutzer und Schlüssel sicherstellen.

Direkte INSERT-/UPDATE-Rechte auf Bestandsmengen sind für Client-Rollen nicht vorgesehen.

## Bestandsentnahme
Eine PostgreSQL-RPC-Funktion `remove_stock` bucht eine Entnahme atomar:
- Benutzer und Workspace-Mitgliedschaft prüfen.
- Quellposten sperren und verfügbare Menge prüfen.
- Teilentnahme: Menge reduzieren.
- Vollständige Entnahme: Materialposten bei exakt erreichter Menge null löschen.
- Eine unveränderliche `removal`-Bewegung mit Produkt, Charge, Ablaufdatum, Standort, Menge, Einheit, Benutzer und Quellposten-ID speichern.
- Idempotenzschlüssel gegen doppelte Wiederholung absichern.
- Bei Fehler vollständig zurückrollen.

Die Entnahme ist auch für bereits archivierte Standorte oder Produkte zulässig, damit vorhandene Bestände abgebaut werden können. Die Bewegungs-Snapshotdaten bleiben nach dem Löschen des Materialpostens erhalten.

## Atomare Umlagerung
Eine PostgreSQL-RPC-Funktion erledigt alles in einer Transaktion:
- Benutzer und Workspace-Mitgliedschaft/Rolle validieren.
- Quell-/Zielstandort im selben Workspace und aktiv prüfen; Quelle != Ziel.
- Quellposten anhand Standort, Produkt, Charge, Ablaufdatum finden und FOR UPDATE sperren.
- Menge validieren.
- Zielposten mit identischer Identität finden.
- Zielmenge atomar erhöhen oder neuen Posten anlegen.
- Quellmenge reduzieren; bei exakt null Quellposten löschen.
- Bewegung vom Typ `transfer` protokollieren.
- Idempotenzschlüssel gegen doppelte Wiederholung absichern.
- Bei Fehler Rollback.

Sperrreihenfolge konsistent halten, Unique Constraint als Race-Condition-Schutz verwenden und parallele Transfers testen.

Bevorzugt SECURITY INVOKER. Privilegierte Ausführung nur nach konkreter Begründung; dann Funktion in nicht exponiertem Schema, festes search_path, strikte auth.uid()- und Mitgliedschaftsprüfung, eingeschränkte EXECUTE-Grants und Security-Review. SECURITY DEFINER niemals pauschal zur Umgehung von RLS verwenden.

## Implementierungsstand Datenbank V0.1 (Stand 2026-12-11)
- Die Initialmigration `supabase/migrations/20261209072000_initial_schema.sql` ist auf Supabase Production angewendet; `npx supabase migration list --remote` bestätigt Version `20261209072000`.
- Die sechs Anwendungstabellen (`workspaces`, `workspace_members`, `locations`, `products`, `stock_items`, `stock_movements`) sind vorhanden. RLS ist auf allen sechs Tabellen aktiviert.
- pgTAP-Prüfungen liegen unter `supabase/tests/database/initial_schema.test.sql` (Schema/Rechte) und `supabase/tests/database/stock_operations.test.sql` (Zugänge, Zusammenführung, Teil-/Vollentnahme mit Löschung des leeren Postens, atomare Umlagerungs-Rollbacks, Idempotenz und Workspace-Isolation). Lokal bestanden 64/64 Tests; `supabase db lint --level error` meldete keine Schemafehler.
- Vier zusätzliche Foreign-Key-Indizes wurden zunächst manuell über den Supabase SQL Editor direkt auf Production angelegt: `stock_items(workspace_id, product_id)`, `stock_movements(workspace_id, product_id)`, `stock_movements(workspace_id, from_location_id)` und `stock_movements(workspace_id, to_location_id)`.
- Die Anweisungen sind inzwischen als idempotente Folge-Migration `supabase/migrations/20261211014000_add_stock_foreign_key_indexes.sql` versioniert (`CREATE INDEX IF NOT EXISTS`). **Die SQL-Anweisungen wurden bereits manuell auf Production ausgeführt; die Folge-Migration ist dort noch nicht in der Migrationshistorie registriert.** Nach lokalem Test kann `npx supabase db push --dry-run --remote` geprüft und anschließend `npx supabase db push --remote` ausgeführt werden. `IF NOT EXISTS` verhindert dabei eine doppelte Indexanlage.
- `.env`-Dateien und Secrets bleiben ausgeschlossen.

## Mandantentrennung / RLS
- RLS auf allen exponierten Tabellen.
- Workspace-Mitgliedschaft und erforderliche Rolle in jeder Policy prüfen.
- V0.1: alle Mitglieder pflegen Standorte/Produkte und buchen Bestand; Owner/Admin verwalten Workspace und Mitgliedschaften. Feinere Rechte folgen später.
- TO authenticated allein ist keine ausreichende Autorisierung.
- UPDATE-Policies benötigen USING und WITH CHECK.
- Keine Autorisierung anhand user_metadata.
- Views später mit security_invoker oder anderweitig sicher kapseln.
- Data-API-Grants getrennt von RLS prüfen.
- Fremd-Workspace-Zugriffe in Tests negativ prüfen.

## Vorgeschlagene Struktur
src/routes, src/components, src/features/locations, products, stock, movements, src/lib/supabase, validation, permissions, types.  
supabase/migrations und supabase/tests.

## Umsetzungsregeln
Keine Secrets im Repository. .env.example nur mit Variablennamen/Platzhaltern. Paketversionen pinnen, Lockfile und generierte DB-Typen committen. Kritische Geschäftslogik nicht nur im Client implementieren.
