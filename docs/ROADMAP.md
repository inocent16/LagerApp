# LagerApp – Roadmap

## V0.1 – Kernsystem
- [ ] SolidJS 2.x / Solid Start-Mode / TypeScript-Projektgerüst
- [ ] Supabase-Projekt und lokale Supabase-Konfiguration
- [ ] Authentifizierung und Workspace-Mitgliedschaften
- [ ] Flache Standortverwaltung
- [ ] Produktstamm, nicht auf Medizinprodukte beschränkt
- [ ] Standortbezogene Materialposten mit Pflicht-Chargennummer und optionalem Ablaufdatum
- [ ] Identitätsconstraint inklusive NULL-Ablaufdatum-Semantik
- [ ] Atomare Umlagerung mit automatischer Zielzusammenführung
- [ ] Bewegungsprotokoll und Idempotenz
- [ ] RLS-/Berechtigungstests
- [ ] Standortübersicht, Standortdetails, Posten anlegen/bearbeiten/verschieben

## V0.2 – Komfort
- [ ] Standortübergreifende Suche
- [ ] Filter nach Produkt, Charge und Ablaufdatum
- [ ] Ablaufdatenübersicht und konfigurierbare Warnschwellen
- [ ] Bestandskorrektur mit Bewegungsgrund

## V0.3 – Datenaustausch
- [ ] Barcode-/QR-Scan nach Geräte-/Browserprüfung
- [ ] CSV-Import und -Export

## V0.4 – Lagerkontrolle
- [ ] Inventur und Soll-Ist-Abgleich
- [ ] Mindestbestände und Warnungen
- [ ] Erweiterte Berichte

## V1.0 – Produktivbetrieb
- [ ] Rollen- und Rechteverwaltung ausbauen
- [ ] Audit- und Sicherheitsreview
- [ ] Backup-/Restore- und Betriebsabläufe
- [ ] Automatisierte Tests für kritische Bestandslogik
- [ ] Performance- und Usability-Review

Optionale spätere Module sollen einzeln aktivierbar bleiben. Chargenverwaltung und Umlagerungslogik sind verpflichtend ab V0.1.
