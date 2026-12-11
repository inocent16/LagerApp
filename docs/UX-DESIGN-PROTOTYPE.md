# UX-Designvorschlag – Figma-Make-Prototyp

Stand: 2026-12-11  
Quelle: bereitgestellter Export `Standortbasierte Lager-App.zip` (Figma Make), insbesondere `src/App.tsx` und `src/index.css`.

## Zweck und Einordnung

Dieses Dokument hält den aktuellen UI-/UX-Vorschlag als Referenz für die weitere Implementierung fest. Es beschreibt den vorliegenden klickbaren Prototyp, nicht bereits produktiv implementierte Funktionen. Die Demo verwendet lokale Beispieldaten und React-State; sie ist nicht direkt die Zielimplementierung der LagerApp.

Der Export basiert auf React 19, Vite und Tailwind CSS 4. Das Projektziel bleibt der im jeweiligen Projektstand festgelegte Solid-Stack. Deshalb sollen Interaktionskonzept und visuelle Sprache übernommen und in der vorhandenen Architektur neu umgesetzt werden, nicht die React-Anwendung unverändert kopiert werden.

## Produkt- und Navigationskonzept

Die Anwendung ist als einfache, standortorientierte Bestandsverwaltung gestaltet. Der Einstieg und die Navigation bestehen aus vier Hauptbereichen:

1. **Übersicht** – kompakter Gesamtüberblick über Standorte, Chargen und Einheiten sowie eine standortübergreifende Liste bald ablaufender Chargen.
2. **Bestand** – Bestandsliste des aktuell ausgewählten Standorts mit Aktionen, Suche und Ablaufdatum-Filtern.
3. **Standorte** – Liste der Lagerorte; Auswahl eines Standorts führt in dessen Bestand.
4. **Bewegungen** – chronologische Liste der erfassten Einlagerungen, Entnahmen und Umbuchungen mit Benutzerzuordnung.

Auf großen Bildschirmen wird eine linke Seitenleiste verwendet. Auf kleinen Bildschirmen wechselt die Navigation zu einer fixierten unteren Vier-Punkte-Navigation. Der Inhaltsbereich ist responsiv und begrenzt seine maximale Breite. Das Benutzerprofil sitzt oben rechts in der Kopfzeile.

## Workspace- und Rollenverhalten

- Workspaces sind eine administrative Trennung, kein täglicher Navigationsbereich für Mitglieder.
- Mitglieder sehen nur den ihnen zugewiesenen Workspace-Namen; es gibt für sie keinen Workspace-Wechsel und keine Möglichkeit, Workspaces anzulegen.
- Owner/Admins können zwischen ihren zugewiesenen Workspaces wechseln und einen separaten Test-Workspace anlegen.
- Ein Konto ohne Workspace-Zuweisung kann sich anmelden, erhält aber keinen Zugriff auf Lagerdaten und muss durch einen Administrator freigeschaltet werden.

## Ansichten und Interaktionen

### Übersicht

- Dunkelblauer, grafisch illustrierter Kopfbereich mit den Kennzahlen Standorte, Chargen und Einheiten.
- Bereich **„Läuft bald ab“** über alle Standorte; im Prototyp ist das Zeitfenster fest auf die nächsten 30 Tage eingestellt.
- Ablaufstatus werden als gut erkennbare, farbige Kennzeichnungen dargestellt.
- Der Bereich soll schnelle Orientierung geben, ohne die eigentliche Bestandsverwaltung zu ersetzen.

### Standorte

- Standorte erscheinen als auswählbare Einträge/Karten mit Name und ergänzender Ortsbeschreibung.
- Ein Standort kann direkt angelegt werden.
- Die Ortsbeschreibung im Prototyp (z. B. „Halle A · Erdgeschoss“) ist eine einfache Anzeigeinformation. Sie begründet keine verschachtelte Gebäude-/Raum-/Regalhierarchie.

### Bestand eines Standorts

- Standortauswahl direkt im Bestandsbereich. Der Bestand ist immer auf genau einen aktiven Standort begrenzt; eine Ansicht „Alle Standorte“ gibt es dort nicht.
- Aktionsbereich in der Reihenfolge **Produkt hinzufügen**, **Sammelentnahme** und **Auffüllen**.
- Suchfeld für Produktname oder Chargennummer.
- Filter: alle Chargen, läuft bald ab, abgelaufen, ohne Ablaufdatum.
- Desktop zeigt Produkt, Charge, Menge, Ablaufdatum und Status tabellarisch; mobil werden dieselben Informationen als kompaktere Zeilen angeordnet.
- Ein Chargen-Aktionsdialog bietet Entnahme und Umbuchung.

### Produkt hinzufügen

- Produktstammdaten werden nicht als eigener Navigations-/Verwaltungsbereich angezeigt. Im Einlagerungsdialog wird ein vorhandenes Produkt ausgewählt oder inline ein neues Produkt mit Name und Einheit sowie optionalem Hersteller/Beschreibung angelegt. Der Produktstamm bleibt ein technisches Datenbankmodell für konsistente Bezüge in Beständen und Bewegungen.

- Produktname (Auswahl oder Inline-Neuanlage), aktueller Standort, Chargennummer, Menge und optionales Ablaufdatum werden in einem Dialog erfasst.
- Im Prototyp wird eine bereits vorhandene Produkt-/Chargenkombination am Standort mengenmäßig erhöht, sofern das Ablaufdatum übereinstimmt.
- Ein Konflikt mit abweichendem Ablaufdatum wird als Validierungsfehler angezeigt.

### Auffüllen und Sammelentnahme

- **Sammelentnahme** öffnet eine Suche nach Produkt oder Chargennummer. Mehrere Positionen und individuelle Mengen werden in einem Vorgang aus dem geöffneten Standort ausgebucht.
- **Auffüllen** übernimmt ausgewählte Chargenmengen von anderen Standorten in den gerade geöffneten Zielstandort.
- Für jede Position wird die Charge über eine Suche nach Produkt oder Chargennummer ausgewählt.
- Die Demo verhindert, dass dieselbe Charge in einem Vorgang mehrfach ausgewählt wird, und prüft die verfügbare Menge.

### Einzelentnahme und Umbuchung

- Die Aktion wird aus dem Chargenmenü gestartet.
- Menge muss positiv sein und darf den verfügbaren Bestand nicht überschreiten.
- Bei Umbuchung wird am Ziel ein passender Posten zusammengeführt oder ein neuer Posten angelegt; die Demo weist abweichende Ablaufdaten als Konflikt zurück.
- Die Bewegungsansicht zeigt die resultierenden Vorgänge und ein im Prototyp ausgewähltes Demoprofil.

## Visuelle Sprache

Die Gestaltung ist sachlich, freundlich und auf gute Lesbarkeit ausgerichtet:

- Dunkles Blau als primäre Marken-/Navigationsfarbe; sehr helle, bläuliche Flächen für aktive Zustände und Informationsgruppen.
- Rot als Akzentfarbe für primäre Aktionen und wichtige Aufmerksamkeitspunkte.
- Helle, zurückhaltende Seitenhintergründe, weiße Karten/Dialogsflächen und feine blau-graue Trennlinien.
- Abgerundete Karten, Buttons und Eingabefelder; großzügige Abstände und klar gruppierte Formulare.
- DM Sans für Fließtext und Manrope für Überschriften/Display-Typografie.
- Statusfarben unterscheiden bald ablaufende, abgelaufene, gültige und nicht datierte Chargen.
- Fokuszustände, semantische Beschriftungen, Statusmeldungen und Reduced-Motion-Unterstützung sind im Export bereits berücksichtigt und sollen bei der Umsetzung erhalten bleiben.

## Abgleich mit dem fachlichen Datenmodell

Die UI folgt grundsätzlich dem zentralen Prinzip **Standort → Materialposten**: Bestände werden immer im Kontext eines Standorts angezeigt und bearbeitet. Die Gestaltung passt damit zum Domänenmodell der LagerApp.

Bei der Implementierung gelten jedoch die fachlichen Regeln aus DEVNOTES und ARCHITECTURE verbindlich:

- Produktstammdaten bleiben eigenständige Workspace-Daten; der Produktname wird in der echten Anwendung nicht als frei duplizierter Stammdatensatz pro Einlagerung behandelt.
- Ein Materialposten ist durch Standort, Produkt, Chargennummer und optionales Ablaufdatum identifiziert. Die Chargennummer ist Pflicht.
- Identische Materialposten an verschiedenen Standorten bleiben getrennte Bestände.
- Zugang, Entnahme und Umlagerung müssen über die vorgesehenen abgesicherten, idempotenten Datenbankoperationen erfolgen. Client-State darf keinen autoritativen Bestand simulieren.
- Bewegungen werden aus der unveränderlichen Bewegungshistorie geladen; ein vom Benutzer frei wechselbares Demoprofil ersetzt keine Supabase-Authentifizierung.
- Die Datenbank unterstützt Mengen mit bis zu drei Nachkommastellen (`NUMERIC(14,3)`). Die im Prototyp verwendeten ganzzahligen Stück-Eingaben dürfen daher nicht ungeprüft als endgültige Mengenspezifikation übernommen werden; die Einheit des Produkts muss die Darstellung und Eingabe bestimmen.
- Standortbeschreibungen dürfen in der UI angeboten werden, ohne eine Hierarchie in das flache Standortmodell einzuführen.
- Archivierte Standorte/Produkte und historische Bewegungen müssen entsprechend den Regeln aus den Architekturunterlagen behandelt werden.

## Offene Punkte vor der Umsetzung

- Festlegen, ob die Startansicht nach Anmeldung immer die Gesamtübersicht oder – abhängig vom Nutzungskontext – der zuletzt verwendete Standort sein soll.
- Warnschwelle für bald ablaufende Chargen konfigurierbar machen oder die 30 Tage zunächst als Produktentscheidung bestätigen.
- Mengenformat und Eingabeschritte aus der Produkteinheit ableiten (Stück, kg, Liter usw.).
- Bearbeiten von Produkt-/Standort-Stammdaten und Materialposten fachlich spezifizieren; der vorliegende Prototyp deckt diese Abläufe nur teilweise ab.
- Leere Zustände, Ladezustände, Fehlerfälle bei Netzwerk/RPC, Berechtigungsfehler und Offline-Verhalten im echten Supabase-Betrieb ergänzen.
- Barcode-/QR-Scan ist im Prototyp nicht umgesetzt und bleibt eine spätere Erweiterung.
- Die mobile Bedienung auf realen Geräten und die Bedienbarkeit mit Tastatur/Screenreader vor Freigabe prüfen.

## Umsetzungsleitlinie

Der Prototyp ist eine UX-Referenz und keine neue technische Architekturentscheidung. Bei Abweichungen haben die akzeptierten Architekturentscheidungen, Datenbank-Constraints, RLS-Regeln und RPC-Verträge Vorrang. Die Oberfläche soll die beschriebenen Abläufe mit möglichst wenigen Klicks anbieten und Bestandsänderungen erst nach bestätigter erfolgreicher Serveroperation als abgeschlossen anzeigen.


## Administration

Die linke Navigation enthält für Plattform-Administratoren einen eigenen Abschnitt **ADMINISTRATION**. Darunter liegt ein Administrationsbereich mit zwei getrennten Reitern:

- **Workspaces:** alle Workspaces der Anwendung sehen, Namen ändern, neue Workspaces anlegen und die Benutzer sowie deren Rollen je Workspace verwalten.
- **Benutzer:** alle registrierten Konten aus Supabase Auth sehen – einschließlich Konten ohne Workspace-Zuordnung. Angezeigt werden E-Mail-Adresse, Registrierung, letzte Anmeldung, E-Mail-Bestätigung, zugeordnete Workspaces und Kontostatus. Konten können gesperrt und wieder freigeschaltet werden.

Workspace-Mitgliedschaften und Konten sind unterschiedliche Dinge: Ein Konto kann existieren, ohne einem Workspace zugeordnet zu sein. Die Benutzerliste kommt deshalb aus Supabase Auth und nicht aus `workspace_members`.

Der globale Administrationszugriff erfordert das serverseitig gesetzte Supabase-Auth-Attribut `app_metadata.lagerapp_admin = true`. Workspace-Owner oder Workspace-Admins erhalten allein durch ihre Workspace-Rolle keinen globalen Einblick in alle Benutzer und Workspaces. Das Attribut muss von einem vertrauenswürdigen Administrator über Supabase Dashboard → Authentication → Users → App Metadata gesetzt werden; `user_metadata` ist dafür ungeeignet, da Nutzer diese Daten selbst ändern können.

Die sichere Auflistung und Kontosperrung übernimmt die serverseitige Edge Function `admin-console`; ein Secret-Key wird niemals im Browser verwendet. Die Funktion ist im Repository enthalten, aber noch nicht in das Supabase-Projekt deployed.
