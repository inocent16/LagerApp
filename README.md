# LagerApp

Standortbasiertes Bestands- und Chargenverwaltungssystem. LagerApp verwaltet Produkte an flachen Lagerstandorten. Jeder Bestandseintrag (Materialposten) gehört genau einem Standort und wird dort anhand von Produkt, Chargennummer und optionalem Ablaufdatum identifiziert.

## Projektstatus

- Aktuell: Datenbankschema vorbereitet, Review und lokale Tests ausstehend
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

Das GitHub-Repository und das Supabase-Projekt (Frankfurt, PostgreSQL 17) sind eingerichtet. Die erste Migration liegt auf dem Feature-Branch `feat/initial-database-migration`; sie wurde noch nicht auf Supabase angewendet. Vor dem Deployment sind lokale Migrationstests und ein SQL-/Security-Review erforderlich.
