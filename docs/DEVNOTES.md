# LagerApp – Development Notes

Stand: 2026-12-09  
Status: Datenbankschema vorbereitet; lokale Tests und Deployment stehen noch aus.

## Produktziel
LagerApp ist eine einfache, schnelle und standortorientierte Bestandsverwaltung. Medizinische Materialien sind ein wichtiger Anwendungsfall, das System ist aber nicht darauf beschränkt. Wenige Klicks und eine klare Bedienung haben hohe Priorität.

## Unverhandelbares Domänenprinzip
**Standort → Materialposten**
- Jeder Materialposten gehört genau einem Standort.
- Ein Standort kann viele Materialposten enthalten.
- Ein Produkt kann an mehreren Standorten vorkommen.
- Dasselbe Produkt kann am selben Standort mehrere Materialposten haben, wenn Charge oder Ablaufdatum unterschiedlich sind.
- Identische Materialposten an verschiedenen Standorten bleiben getrennte Datensätze.
- Keine globale, bestandsführende Chargen-Entität.

## Identität
Identitätsmerkmale: Standort, Produkt, Chargennummer und optionales Ablaufdatum. Die Chargennummer ist Pflicht. Das Ablaufdatum ist optional. Zwei fehlende Ablaufdaten gelten als gleich; ein fehlendes Ablaufdatum ist nicht gleich einem konkreten Datum. Hersteller, Seriennummer und freie Zusatzattribute gehören zunächst nicht zum Identitätsschlüssel.

## Mengen und Einheiten
- Menge ist strikt größer als null.
- Datenbanktyp initial NUMERIC(14,3).
- Einheit wird zunächst am Produkt geführt.

## Umlagerung
1. Quellbestand prüfen und sperren.
2. Am Ziel nach gleicher Produkt-, Chargen- und Ablaufdatum-Identität suchen.
3. Bei Treffer Zielmenge erhöhen, sonst neuen Zielposten anlegen.
4. Quellmenge reduzieren.
5. Bewegungsdatensatz schreiben.
6. Alles in einer Datenbanktransaktion committen oder vollständig zurückrollen.

Bestand darf nicht negativ werden. Quelle und Ziel müssen verschieden sein. Ein vollständig geleerter Quellposten wird entfernt, die Bewegungshistorie bleibt bestehen. Race Conditions müssen durch Sperren, Unique Constraint und atomisches Upsert verhindert werden. Idempotenz für Request-Retries vorsehen.

## Bestandsentnahme
- Entnahme erfolgt ausschließlich über die idempotente RPC `remove_stock`.
- Die gewünschte Entnahmemenge muss größer null sein und darf den verfügbaren Bestand nicht überschreiten.
- Bei Teilentnahme wird die Menge des Materialpostens reduziert.
- Bei vollständiger Entnahme wird der Materialposten gelöscht.
- Jede Entnahme wird als unveränderliche Bewegung vom Typ `removal` gespeichert.
- Die Historie enthält weiterhin die Quellposten-ID sowie Standort-, Produkt-, Chargen-, Ablaufdatum- und Mengensnapshot.
- Entnahmen bleiben auch bei archivierten Standorten/Produkten möglich, damit Restbestände abgebaut werden können.

## Standorte und Produkte
Standortstruktur ist flach; kein Parent-/Hierarchiefeld in V0.1. Standort mindestens mit Name, optionalem Code und Aktiv-Status. Produkte sind workspacebezogene Stammdaten mit Name, optionalem Hersteller/Beschreibung und Basiseinheit.

## Bewegungsprotokoll
Jede Bestandsbewegung (Zugang, Umlagerung oder Entnahme) protokolliert Produkt, Charge, Ablaufdatum, Quell- und Zielstandort, Menge, Einheit, Benutzer, Zeitstempel sowie optional Notiz und Idempotenzschlüssel. Historie bleibt nach dem Entfernen leerer Quellposten erhalten.

## UX
- Standortübersicht als primärer Einstieg.
- Standort öffnen zeigt dessen Materialposten.
- Materialposten direkt anlegen, bearbeiten und verschieben.
- Automatische Zusammenführung beim Verschieben; keine manuelle Dublettenpflege.
- Mobile Bedienbarkeit und spätere Scan-Unterstützung berücksichtigen.

## Sicherheit
- Supabase Auth und Workspace-Mitgliedschaften.
- RLS auf allen Tabellen im exponierten Schema.
- Workspace-Autorisierung zusätzlich zur Authentifizierung.
- V0.1-Basisrechte: alle Mitglieder dürfen Standorte/Produkte pflegen sowie Bestandszugänge, Umlagerungen und Entnahmen ausführen; Owner/Admin verwalten Workspace und Mitgliedschaften.
- Keine Autorisierung auf Basis editierbarer User-Metadata.
- Keine Service-Role-/Secret-Keys im Browser.
- Kritische Bestandsoperationen nur über abgesicherte serverseitige Funktionen/RPCs.
- RLS und SQL-Grants getrennt korrekt konfigurieren und testen.

## V0.1 Abnahmekriterien
- Anmeldung, Workspace-Mitgliedschaften und flache Standorte.
- Produktstamm unabhängig von Beständen.
- Materialposten mit Produkt, Pflicht-Chargennummer, optionalem Ablaufdatum und Menge.
- Unterschiedliche Charge oder Ablaufdatum erzeugt getrennte Posten.
- Gleiche Identität am selben Standort wird mengenmäßig zusammengeführt.
- Identische Posten an verschiedenen Standorten bleiben getrennt.
- Umlagerung addiert am Ziel oder legt neuen Posten an, reduziert die Quelle und protokolliert die Bewegung.
- Teilentnahmen reduzieren den Bestand; vollständige Entnahmen löschen den Materialposten und behalten die Historie.
- Keine negativen Bestände; Workspace-Daten per RLS isoliert.

## Datenbankmigration V0.1 – Vorbereitungsstand
- Supabase-Projekt ist eingerichtet (PostgreSQL 17, Region Frankfurt).
- Erste Migration: `supabase/migrations/20261209072000_initial_schema.sql`.
- Bestandszugänge, Umlagerungen und Entnahmen laufen über idempotente RPCs und schreiben unveränderliche Bewegungsdatensätze. Identische Bestandsidentitäten am selben Standort werden beim Zugang atomar zusammengeführt.
- Direkte UPDATE-Rechte auf Bestandsmengen und Schreibrechte auf die Bewegungshistorie sind für `authenticated` gesperrt.
- pgTAP-Struktur-/Rechteprüfungen liegen unter `supabase/tests/database/initial_schema.test.sql`; Bestandszugang, Zusammenführung, atomare Umlagerung/Rollback, Teil-/Vollentnahme, Idempotenz und Workspace-Isolation werden unter `supabase/tests/database/stock_operations.test.sql` geprüft.
- Die Migration liegt auf `feat/initial-database-migration`, ist noch nicht auf das Supabase-Projekt angewendet und noch nicht lokal ausgeführt.
- Das Supabase-CLI-Projektgerüst (`supabase/config.toml`) muss noch lokal mit `supabase init` erzeugt und eingecheckt werden.
- Supabase CLI v3 verwendet standardmäßig den lokalen Stack. Remote-Ziele müssen ausdrücklich mit `--remote=<project-ref>` angegeben werden; Remote-Änderungen verlangen eine Bestätigung bzw. in nicht-interaktiven Läufen `--yes`. Niemals versehentlich `db reset --remote` auf dem produktiven Projekt verwenden.

Dieses Dokument beschreibt Anforderungen und Entscheidungen, nicht bereits produktiv ausgerollte Funktionen. Die Migration muss vor dem Deployment lokal getestet und sicherheitstechnisch geprüft werden.
