# LagerApp – Architecture Decision Records

## ADR-001: Standort besitzt den Materialposten
Status: Accepted. Materialposten sind standortgebundene Bestandsdatensätze. Keine globale Chargenentität als Bestandsinhaber. Identische Posten an zwei Standorten sind zwei Datensätze.

## ADR-002: Identitätsmerkmale
Status: Accepted. Identität: Standort + Produkt + Chargennummer + optionales Ablaufdatum. Chargennummer Pflicht, Ablaufdatum optional. Zwei NULL-Ablaufdaten sind gleich; NULL und konkretes Datum sind verschieden.

## ADR-003: Flache Standortstruktur
Status: Accepted. Standorte sind eine flache Liste ohne Gebäude-/Raum-/Schrank-Hierarchie in V0.1.

## ADR-004: Automatische Zusammenführung bei Umlagerung
Status: Accepted. Gleiche Produkt-/Chargen-/Ablaufdatum-Identität am Ziel: Menge addieren. Sonst Zielposten anlegen. Quelle reduzieren. Alles atomar und protokolliert.

## ADR-005: Ablaufdatum optional
Status: Accepted. Posten dürfen ohne Ablaufdatum existieren.

## ADR-006: Tech-Stack
Status: Accepted, konkrete Paketversionen vor Scaffold verifizieren. SolidJS 2.x, Solid Start-Mode auf Vite, offizieller Solid Router 2.x, TypeScript, Supabase PostgreSQL/Auth, Zod, Vitest, Playwright. TanStack Query zunächst nicht aufnehmen.

## ADR-007: Mandantenfähigkeit
Status: Accepted. Workspacebezogene Daten und Mitgliedschaften. RLS auf exponierten Tabellen verpflichtend und getestet.

## ADR-008: Modularität und UX
Status: Accepted. Wenige Klicks, Standortübersicht als Einstieg. Medizinische Produkte als wichtiger, aber nicht ausschließlicher Anwendungsfall. Optionale Erweiterungen modular; Chargenverwaltung ist Kernfunktion.


## ADR-009: Bestandszugang und Mengenänderungen über RPC
Status: Accepted. Neue Bestände werden über eine idempotente `add_stock`-RPC angelegt; gleiche Identitäten am selben Standort werden atomar zusammengeführt. Zugänge, Umlagerungen und Entnahmen werden als unveränderliche Bewegungen (`receipt` / `transfer` / `removal`) protokolliert. Direkte Client-Updates an Bestandsmengen und direkte Schreibzugriffe auf die Bewegungshistorie sind gesperrt.

## ADR-010: V0.1-Basisrechte
Status: Accepted. Alle Workspace-Mitglieder dürfen in V0.1 Standorte und Produkte pflegen sowie Bestandszugänge, Umlagerungen und Entnahmen ausführen. Nur Owner und Admins dürfen Workspace-Stammdaten ändern und Mitgliedschaften verwalten. Granulare Berechtigungen bleiben einer späteren Ausbaustufe vorbehalten.

## ADR-011: Bestandsentnahme über remove_stock
Status: Accepted. Entnahmen laufen über eine idempotente `remove_stock`-RPC und werden als unveränderliche `removal`-Bewegung protokolliert. Bei Teilentnahme wird die Menge reduziert; bei vollständiger Entnahme wird der Materialposten entfernt. Der Bewegungsdatensatz behält die Quellposten-ID und den vollständigen Snapshot, auch wenn der Materialposten gelöscht wird.

## ADR-012: Indizes für Stock-Fremdschlüssel
Status: Accepted. Die vier zusammengesetzten B-Tree-Indizes auf `stock_items(workspace_id, product_id)`, `stock_movements(workspace_id, product_id)`, `stock_movements(workspace_id, from_location_id)` und `stock_movements(workspace_id, to_location_id)` unterstützen Fremdschlüssel-Prüfungen und workspacebezogene Abfragen. Sie wurden zunächst manuell im Supabase SQL Editor auf Production angelegt. Die Folge-Migration `20261211014000_add_stock_foreign_key_indexes.sql` verwendet `CREATE INDEX IF NOT EXISTS`, damit der Zustand reproduzierbar versioniert und mit der Remote-Migrationshistorie abgeglichen werden kann.
