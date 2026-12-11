# LagerApp – Architektur

Stand: 2026-12-09. Zielarchitektur beschlossen; konkrete Paketversionen und APIs vor Scaffold gegen aktuelle offizielle Releases prüfen.

## Stack
- SolidJS 2.x
- Solid Start-Mode auf Vite für Fullstack/SSR über den offiziellen Solid-2-Vite-Plugin-Stack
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
- Die Folge-Migration `20261211080000_admin_only_workspace_creation.sql` beschränkt das Anlegen zusätzlicher Workspaces auf bestehende Owner/Admin-Mitglieder. Sie ist im Repository vorbereitet, aber noch nicht auf Production angewendet.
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


## Frontend-Scaffold (2026-12-11)

Das UI-Scaffold übernimmt die Navigation, Kennzahlen, Ablaufhinweise, Standortkarten, Bestandsfilter, Chargenaktionen und Bewegungsübersicht aus der Figma-Referenz. Es ist in SolidJS 2.x und Solid Router 2.x umgesetzt; die Daten werden aus den bestehenden Workspace-Tabellen gelesen.

**Framework-Kompatibilität:** Das aktuelle offizielle SolidStart-2-Grundgerüst verwendet weiterhin Solid 1.x und Router 1.x. Um die akzeptierte Solid-2-/Router-2-Architektur nicht durch inkompatible Major-Versionen zu unterlaufen, nutzt das Scaffold `@solidjs/vite-plugin` im `start: true`- und `ssr: true`-Modus, `filesystem-routing` sowie `@solidjs/router` 2.x. Das ist die Vite-basierte Start-/SSR-Integration für den beschlossenen Solid-2-Stack.

Implementiert sind Authentifizierung, Workspace-Erstellung und -Wechsel, Standort- und Produktstammdaten, Einlagerung, Entnahme, Umlagerung, Sammelentnahme sowie Bewegungs- und Ablaufübersichten. Bestandsänderungen werden ausschließlich über `add_stock`, `remove_stock` und `transfer_stock` gebucht. Die Oberfläche zeigt eine erfolgreiche Buchung erst nach erfolgreicher RPC-Antwort an.

Die aktuelle Datenintegration verwendet `@supabase/ssr` mit einem Browserclient und Publishable-/Anon-Key. Die dedizierte serverseitige Cookie-Integration in Server-Funktionen, generierte Datenbanktypen, E2E-Tests und CI sind noch ausstehend. Die Anwendung ist daher ein funktionsfähiger Implementierungsstand, aber noch nicht als vollständig produktionsreif freigegeben.

Die Production-Migrationsliste wurde beim Scaffold-Abgleich geprüft: aktuell ist `20261209072000_initial_schema` registriert. Die sechs Tabellen, aktivierte RLS-Regeln und die vier RPC-Endpunkte `create_workspace`, `add_stock`, `remove_stock` und `transfer_stock` sind vorhanden. Für das Frontend war keine Änderung am Production-Schema erforderlich.


## Administrationsbereich und Auth-Benutzer

Der Administrationsbereich besitzt die Reiter Workspaces und Benutzer. Die Workspace-Liste und die Workspace-Mitgliedschaften werden global geladen. Die globale Benutzerliste stammt aus Supabase Auth (`auth.admin.listUsers`) und enthält damit auch registrierte Konten ohne Zeile in `public.workspace_members`.

Der globale Zugriff ist von Workspace-Rollen getrennt und erfordert das serverseitig gesetzte Attribut `app_metadata.lagerapp_admin = true`. Die Prüfung erfolgt sowohl in der Oberfläche für die Navigation als auch serverseitig in der Edge Function. `user_metadata` wird bewusst nicht als Berechtigungsquelle verwendet, da es vom Benutzer selbst änderbar ist. Das Plattform-Admin-Attribut muss über einen vertrauenswürdigen Admin-Weg gesetzt werden, zum Beispiel im Supabase Dashboard unter Authentication → Users → App Metadata.

Privilegierte Lese- und Schreiboperationen laufen ausschließlich über `supabase/functions/admin-console/index.ts`. Die Funktion validiert zuerst die aktuelle Benutzersitzung und das Plattform-Admin-Attribut. Erst danach verwendet sie den serverseitigen Secret-/Service-Role-Key für die Auth-Admin-API und projektweite Workspace-Verwaltung. Die Funktion erlaubt Workspace-Erstellung und -Umbenennung, Mitgliedschaftszuweisung, Rollenänderung, Entzug, Kontosperrung und Entsperrung. Inhaberrollen und das eigene Konto sind vor kritischen Aktionen geschützt; eine Kontolöschung wird nicht angeboten.

**Deploymentstatus:** Der Edge-Function-Quellcode liegt im Repository. In Supabase wurde noch keine Edge Function angelegt oder deployed; das bestehende Projekt hatte bei der Prüfung keine deployten Functions. Die UI für die globale Benutzerliste wird erst nach dem separaten Deployment von `admin-console` funktionieren. Der Deployment-Schritt ist nicht Teil dieses GitHub-Commits. Es wurden keine Production-Daten oder -Schemas geändert.
