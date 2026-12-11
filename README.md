# LagerApp

Standortbasiertes Bestands- und Chargenverwaltungssystem. LagerApp verwaltet Produkte an flachen Lagerstandorten. Jeder Bestandseintrag gehört genau einem Standort und wird anhand von Produkt, Chargennummer und optionalem Ablaufdatum identifiziert.

## Projektstatus

- Datenbank V0.1 ist auf Supabase Production vorhanden.
- Figma-orientierte SolidJS-2-Oberfläche mit Authentifizierung, standortbezogenem Bestand, Ablaufhinweisen und Bewegungen. Mitglieder arbeiten ausschließlich im freigegebenen Workspace; Workspace-Wechsel und Test-Workspace-Erstellung sind Owner/Admins vorbehalten. Produkt-Auswahl und -Neuanlage finden beim Produkt-Hinzufügen statt.
- Kritische Bestandsänderungen laufen über die vorhandenen RPCs `add_stock`, `remove_stock` und `transfer_stock`.
- Nächste Schritte: SSR-Cookie-Integration in Server-Funktionen, Typgenerierung, automatisierte UI-/E2E-Tests und CI.

## Stack

- SolidJS 2.x, Solid Router 2.x, Vite / Solid start mode
- TypeScript, Zod, Vitest
- Supabase PostgreSQL, Auth und `@supabase/ssr`

## Lokal starten

Voraussetzung: Node.js 24 oder neuer.

```bash
npm install
cp .env.example .env
npm run dev
```

Die `.env.example` enthält bereits die Project URL und den öffentlichen Publishable Key des verbundenen Supabase-Projekts. Nach dem Kopieren ist lokal kein weiterer Konfigurationsschritt nötig. Der Publishable Key ist für Browser-Clients vorgesehen; RLS schützt die Daten. Niemals den `service_role`- oder einen Secret-Key im Browser verwenden.

`npm run typecheck`, `npm test`, `npm run test:smoke` und `npm run build` prüfen Typen, Logik, HTTP-Startseite und Produktionsbuild.

## Fachliche Leitlinien

- Standort → Materialposten; keine globale bestandsführende Chargen-Entität.
- Identität: Standort, Produkt, Chargennummer und optionales Ablaufdatum.
- Mengen bis drei Nachkommastellen; Einheit stammt vom Produkt.
- Bestandsänderungen ausschließlich über abgesicherte, idempotente Datenbank-RPCs.
- RLS und Workspace-Mitgliedschaft schützen sämtliche Mandantendaten. Workspace-Erstellung ist auf Owner/Admin-Mitglieder beschränkt.
- Stammdaten werden archiviert statt gelöscht; Bewegungen bleiben unveränderlich.

## Dokumentation

- [Architektur](docs/ARCHITECTURE.md)
- [Entscheidungen](docs/DECISIONS.md)
- [UX-Designreferenz](docs/UX-DESIGN-PROTOTYPE.md)
- [Entwicklungsnotizen](docs/DEVNOTES.md)
- [Roadmap](docs/ROADMAP.md)


## Administration

Der Administrationsbereich ist in die Reiter **Workspaces** und **Benutzer** getrennt. Der globale Bereich ist ausschließlich für Plattform-Administratoren sichtbar. Der Zugriff wird über das serverseitig gesetzte Supabase-Auth-Attribut `app_metadata.lagerapp_admin = true` vergeben. Workspace-Rollen allein reichen für den globalen Zugriff ausdrücklich nicht aus. Das Attribut darf nur über vertrauenswürdige Admin-Wege (z. B. Supabase Dashboard → Authentication → Users → App Metadata) gesetzt werden, niemals über `user_metadata` oder einen Browser-Client.

**Workspaces:** alle Workspaces sehen, Namen ändern, neue Workspaces anlegen und Benutzer sowie Rollen je Workspace verwalten.

**Benutzer:** alle registrierten Supabase-Auth-Konten sehen – auch Konten ohne Workspace-Zuordnung. Angezeigt werden E-Mail-Adresse, Registrierungsdatum, letzte Anmeldung, E-Mail-Bestätigung, Workspace-Zuordnungen und Kontostatus. Konten können gesperrt und wieder freigeschaltet werden; eine unwiderrufliche Kontolöschung wird bewusst nicht angeboten.

Die globale Kontenliste und privilegierte Aktionen laufen ausschließlich über die Edge Function `admin-console`. Sie prüft Sitzung und das serverseitig gesetzte Plattform-Admin-Merkmal. Der Secret-/Service-Role-Key wird nur serverseitig verwendet. Die Funktion liegt unter `supabase/functions/admin-console/index.ts` und muss separat in das Supabase-Projekt deployed werden. Sie ist durch die Repository-Änderung noch nicht in Production aktiv.
