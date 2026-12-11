# LagerApp

Standortbasiertes Bestands- und Chargenverwaltungssystem. Jeder Materialposten gehört genau einem Standort und wird dort anhand von Produkt, Chargennummer und optionalem Ablaufdatum identifiziert.

## Projektstatus

- Datenbank-Grundlage V0.1 ist auf Supabase Production bereitgestellt.
- Frontend-Grundgerüst entsteht auf Branch `feat/frontend-scaffold`.
- Stack: Solid 2.x Start-Mode, TypeScript, Supabase PostgreSQL und Auth.
- Verbindliche Details: [DEVNOTES](docs/DEVNOTES.md), [ARCHITECTURE](docs/ARCHITECTURE.md), [ROADMAP](docs/ROADMAP.md), [DECISIONS](docs/DECISIONS.md).

## Lokal starten

Voraussetzung: Node.js 24 oder neuer.

```bash
npm install
cp .env.example .env
npm run dev
```

Die Anwendung läuft unter http://localhost:3000. Der Health-Endpunkt ist unter `/api/health` erreichbar.

Weitere Befehle: `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`.

## Kernprinzip

**Standort → Materialposten**. Chargen sind Eigenschaften standortgebundener Materialposten, keine globalen bestandsführenden Datensätze.

## Frontend-Architektur

- `src/routes`: dateibasierte Seiten und API-Routen.
- `src/components`: gemeinsame UI-Komponenten.
- `src/features`: fachlich getrennte Module für Workspaces, Standorte, Produkte, Bestand und Bewegungen.
- `src/lib`: gemeinsame Hilfsfunktionen und Integrationen.
- `src/lib/supabase`: Browser-/Server-Clients und generierte Datenbanktypen.
- `supabase/`: CLI-Konfiguration, Migrationen und Datenbanktests.

Solid 2 Start-Mode stellt SSR, Server-Funktionen und den Router bereit. Supabase-SSR-Integration und Authentifizierung folgen als eigener Schritt. Keine Service-Role- oder sonstigen Secrets im Browser verwenden.

## Datenbankstatus

Die sechs Anwendungstabellen sind auf Supabase Production vorhanden und RLS ist aktiviert. Lokal wurden 64/64 Datenbanktests bestanden. Details und der noch ausstehende Abgleich der Folge-Migration stehen in [DEVNOTES](docs/DEVNOTES.md).
