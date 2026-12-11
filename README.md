# LagerApp

Standortbasiertes Bestands- und Chargenverwaltungssystem. LagerApp verwaltet Produkte an flachen Lagerstandorten. Jeder Bestandseintrag (Materialposten) gehört genau einem Standort und wird dort anhand von Produkt, Chargennummer und optionalem Ablaufdatum identifiziert.

## Projektstatus

- Aktuell: Datenbank-Grundlage V0.1 auf Supabase Production bereitgestellt; als Nächstes folgen App-Gerüst und Anwendungsfunktionen
- Zielversion: V0.1 – Kernbestand mit Chargenverwaltung und atomaren Umlagerungen
- Tech-Stack: SolidJS 2.x / Solid Start-Mode, TypeScript, Supabase PostgreSQL und Auth
- Verbindliche Details: [DEVNOTES](docs/DEVNOTES.md)
- Architektur: [ARCHITECTURE](docs/ARCHITECTURE.md)
- Versionsplanung: [ROADMAP](docs/ROADMAP.md)
- Entscheidungsprotokoll: [DECISIONS](docs/DECISIONS.md)

## Kernprinzip

**Standort → Materialposten**

Chargen sind Eigenschaften standortgebundener Materialposten und keine globalen, eigenständig bestandsführenden Datensätze. Identische Materialposten an verschiedenen Standorten bleiben getrennte Bestände.

## Entwicklungsleitlinien

- Wenige Klicks und eine einfache, standortorientierte UX.
- Medizinische Produkte sind ein wichtiger Anwendungsfall, aber nicht die einzige zulässige Produktart.
- Sicherheitsrelevante Bestandsänderungen erfolgen server-/datenbankseitig atomar.
- RLS ist für alle exponierten Tabellen verpflichtend.
- Fachlogik und optionale Erweiterungen modular halten.

## Status Infrastruktur

Das GitHub-Repository und das Supabase-Projekt (Frankfurt, PostgreSQL 17) sind eingerichtet. Die Initialmigration `20261209072000_initial_schema.sql` ist auf Production angewendet. Die sechs Anwendungstabellen sind vorhanden und RLS ist auf allen sechs aktiviert. Lokal wurden 64/64 Datenbanktests bestanden; `supabase db lint --level error` meldete keine Schemafehler. Vier Foreign-Key-Indizes wurden zunächst direkt im Supabase SQL Editor auf Production angelegt und sind dort vorhanden. Die idempotente Folge-Migration `20261211014000_add_stock_foreign_key_indexes.sql` versioniert diese Indexe jetzt im Repository; sie muss noch lokal getestet und auf Production angewendet werden, damit die Remote-Migrationshistorie synchron ist.
