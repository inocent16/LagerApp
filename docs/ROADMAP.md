# LagerApp – Roadmap

## V0.1 – Kernsystem

### Datenbank-Fundament
- [x] Supabase-Projekt und lokale Supabase-Konfiguration
- [x] Initiales PostgreSQL-Schema mit sechs Anwendungstabellen
- [x] Workspace-Isolation und RLS auf allen Anwendungstabellen
- [x] RPCs für Zugang, Entnahme und atomare Umlagerung
- [x] pgTAP-Tests: 64/64 lokal bestanden; Schema-Lint ohne Fehler
- [x] Initialmigration auf Production angewendet
- [ ] Folge-Migration für Foreign-Key-Indizes in Remote-Migrationshistorie registrieren

### Anwendung / UI
- [x] SolidJS-2-/Router-2-/Vite-Start-Grundgerüst und responsive Figma-inspirierte Navigation
- [x] Supabase Auth: Registrierung, Anmeldung und Abmeldung
- [x] Workspace-Erstellung und -Wechsel
- [x] Flache Standortverwaltung und Archivierung
- [x] Interner Produktstamm; Produktauswahl und -Neuanlage ausschließlich beim Einlagern
- [x] Standortbezogene Materialposten mit Pflicht-Chargennummer und optionalem Ablaufdatum
- [x] Atomare Einlagerung, Entnahme und Umlagerung über vorhandene RPCs
- [x] Sammelentnahme und Bewegungsprotokoll
- [x] Ablaufübersicht mit 30-Tage-Warnfenster
- [ ] Supabase SSR-Cookie-Integration in serverseitige Datenfunktionen vervollständigen
- [ ] Generierte Datenbanktypen und vollständig typisierte Supabase-Clients
- [ ] UI-/E2E-Tests, CI und reales Geräte-/Accessibility-Review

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
- [ ] Performance- und Usability-Review

Optionale spätere Module sollen einzeln aktivierbar bleiben. Chargenverwaltung und Umlagerungslogik sind verpflichtend ab V0.1.
