# LagerApp – Architektur

Stand: 2026-12-11. Zielarchitektur und UI-Grundgerüst; Paketversionen sind im `package.json` fest gepinnt.

## Stack
- SolidJS 2.x und offizieller Solid Router 2.x
- Vite mit offiziellem `@solidjs/vite-plugin` im Start-/SSR-Modus sowie dateibasierter Routenauflösung
- TypeScript
- Supabase PostgreSQL und Supabase Auth
- `@supabase/ssr` für Cookie-kompatible Clients
- Zod, Vitest; Playwright und pgTAP für weiterführende Tests

**Kompatibilitätshinweis:** SolidStart 2.xs veröffentlichtes App-Template basiert weiterhin auf Solid 1.x und Router 1.x. Da dieses Projekt ausdrücklich Solid 2.x und Router 2.x festgelegt hat, verwendet das Scaffold das offizielle Solid-2-Vite-Start-Template statt das inkompatible `@solidjs/start`-Template. Das ist eine bewusste Anpassung der Framework-Integration, keine Änderung des Solid-2-/Router-2-Ziels.

## Datenmodell
- `workspaces`: Mandantencontainer.
- `workspace_members`: Benutzerzuordnung und Rolle (owner/admin/member).
- `locations`: flache, workspacebezogene Standorte.
- `products`: workspacebezogene Produktstammdaten mit Basiseinheit.
- `stock_items`: standortgebundene Materialposten mit Produkt, Pflicht-Charge, optionalem Ablaufdatum und positiver NUMERIC(14,3)-Menge.
- `stock_movements`: unveränderliche Snapshot-Historie für receipt, transfer und removal.

Die Identität eines Materialpostens ist Workspace + Standort + Produkt + Charge + Ablaufdatum. NULL-Ablaufdaten werden im Unique Constraint als gleich behandelt. Standort und Produkt müssen zum selben Workspace gehören.

## Bestandsoperationen
- Einlagerung ausschließlich über idempotente `add_stock`-RPC.
- Entnahme ausschließlich über idempotente `remove_stock`-RPC.
- Umlagerung ausschließlich über atomare `transfer_stock`-RPC.
- Direkte Client-Updates von Bestandsmengen und Schreibzugriffe auf die Bewegungshistorie sind gesperrt.
- Der Client zeigt Erfolg erst nach erfolgreicher RPC-Antwort.

## Mandantentrennung
RLS ist auf allen sechs Anwendungstabellen aktiviert. Policies prüfen die Workspace-Mitgliedschaft; Rollen sind nicht aus editierbaren User-Metadaten abgeleitet. Bestandsoperationen prüfen zusätzlich die Mitgliedschaft in der Datenbankfunktion.

## Frontend-Module
- `src/components/LagerApp.tsx`: responsive App-Shell, Auth-Flow, Navigation und UI.
- `src/lib/supabase`: Supabase-Client.
- `src/lib/validation.ts`: Zod-Validierung der Eingaben.
- `src/lib/types.ts`: fachliche Frontend-Typen.
- `src/routes` und `src/router.ts`: Solid-2-Routen.
- `supabase/migrations` und `supabase/tests`: versionierte Datenbankänderungen und pgTAP-Tests.

## Umsetzungsstatus
Das Frontend-Grundgerüst deckt Anmeldung/Registrierung, Workspace-Erstellung und -Wechsel, Standort- und Produktverwaltung, Einlagerung, Entnahme, Umlagerung, Sammelentnahme sowie Bewegungs-/Ablaufübersicht ab.

Die aktuelle Datenintegration nutzt den Supabase-Browserclient mit dem Publishable-/Anon-Key; RLS und RPCs bleiben die Sicherheitsgrenze. Die serverseitige SSR-Cookie-Integration in dedizierte Serverfunktionen, generierte Datenbanktypen, automatisierte E2E-Tests und CI sind noch ausstehend. Bis dahin wird die App nicht als vollständig produktionsreif betrachtet.

## Datenbankstatus
- Initialmigration `20261209072000_initial_schema.sql` ist auf Production registriert.
- Sechs Anwendungstabellen vorhanden, RLS auf allen sechs aktiviert.
- RPCs `create_workspace`, `add_stock`, `remove_stock` und `transfer_stock` sind vorhanden.
- 64/64 lokale pgTAP-Tests und Schema-Lint waren laut vorherigem Projektstand erfolgreich.
- Die in den Projektnotizen erwähnte Folge-Migration für Foreign-Key-Indizes ist noch nicht in der Remote-Migrationshistorie registriert; die Remote-Migrationsliste enthält aktuell nur `20261209072000`.
- Keine Produktionsschemaänderung war für das Frontend-Grundgerüst erforderlich.
