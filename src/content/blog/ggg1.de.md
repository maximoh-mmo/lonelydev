---
id: ggg1
title: "🏛️ Aufbau eines Ein-Personen-Studios in Deutschland: Einfache, sichere Dokumentation ohne Enterprise-Ballast"
seoTitle: "Aufbau eines Ein Personen Studios in Deutschland Einfache sichere Dokumentation ohne Enterprise Ballast"
date: "2027-01-04"
category: "Software Engineering"
summary: "Beleuchtet die Architekturprinzipien hinter einem günstigen, statischen Zero-Trust-Dokumentations-Hub für ein Ein-Personen-Indie-Studio in Deutschland – mit klarer Trennung zwischen rein internen Unternehmensdaten und kollaborationstauglichen Engineering-Standards."
project: "Grumpy Git Games"
tags: ["Architecture", "Security", "Zero Trust", "Static Sites", "Solo Studio", "Germany"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Wer ein **Ein-Personen-Indie-Spielestudio in Deutschland** vorbereitet, stößt schnell auf ein Paradoxon: Heute arbeitet man allein, braucht aber von Tag eins an echte Betriebsstruktur. Rechtliche Pflichten, steuerliche Grundlagen, Engineering-Standards, Release-Checklisten und künftiges Onboarding von Freelancern gehören sauber dokumentiert – gleichzeitig rechtfertigt ein Solo-Studio weder teure Enterprise-Lizenzmodelle pro Nutzer noch wartungsintensive Wiki-Server.

Für **Grumpy Git Games** wollte ich eine Dokumentations-Infrastruktur entlang dreier strenger Leitplanken: **langweilige Einfachheit, nahezu null Fixkosten und Defense-in-Depth-Sicherheit**, damit eine spätere Zusammenarbeit mit Externen niemals versehentlich rein interne Unternehmensunterlagen offenlegen kann.

---

## 1. Die Vertrauensgrenze direkt auf Repository-Ebene ziehen

Der häufigste Fehler kleiner Studios besteht darin, alles – Steuerunterlagen, Verträge, Art-Guidelines und Game-Design-Dokumente – in einen einzigen gemeinsamen Workspace zu werfen und darauf zu hoffen, dass Seitenberechtigungen sensible Inhalte zuverlässig trennen. Ein falsch gesetzter Freigabe-Haken genügt, und interne Unterlagen sind sichtbar.

Stattdessen habe ich das Studio-Wissen **strukturell über getrennte Git-Repositories nach Sichtbarkeitsstufen** aufgeteilt:

* **Reine Inhaber-Governance:** Unternehmensbetrieb, deutsche Rechts- und Steuer-Grundlagen, Compliance-Nachweise und Finanz-Checklisten liegen in einem separaten privaten Repository, zu dem Externe niemals eingeladen werden.
* **Kollaborationsfähige Engineering-Standards:** Code-Konventionen, 3D-Asset-Pipelines, Store-Zertifizierungsleitfäden und Release-Checklisten leben in einem eigenen Studio-Playbook-Repository.
* **Projektdokumentation:** Einzelne Spiele-Repositories enthalten ausschließlich die technische und gestalterische Dokumentation des jeweiligen Titels.

Wenn die Vertrauensgrenze mit der Repository-Grenze zusammenfällt, wird Zugriffsschutz zu einer strukturellen Eigenschaft statt zu bloßer Disziplin.

---

## 2. Statische Kompilierung schlägt laufende Wiki-Server

Anstatt ein zustandsbehaftetes Datenbank-Wiki zu betreiben, das Updates, Backups und Plugin-Pflege verlangt, lässt sich ein zentraler Dokumentations-Hub bei jedem Push **statisch aus Markdown kompilieren**:

* **Mehrstufige Validierung vor dem Publish:** Eine Build-Pipeline holt alle registrierten Quellen, prüft interne Links und Frontmatter-Metadaten, erzwingt Pfadregeln je Sichtbarkeitsstufe und verifiziert, dass keine Tokens oder versehentlichen Zugangsdaten in der Ausgabe landen – der Build schlägt fehl, *bevor* etwas veröffentlicht wird.
* **Schnelle, portable Ausgabe:** Da reines HTML, CSS und vorindizierte clientseitige Suche (`Ctrl+K`) entstehen, bleiben die Hosting-Kosten praktisch bei null, und selbst ein lokales Build-Artefakt bleibt offline lesbar.
* **Automatisches Push-to-Publish:** Jedes Quell-Repository löst bei Änderungen unter `docs/` automatisch einen Rebuild aus, sodass der Hub ohne manuelles Kopieren aktuell bleibt.

---

## 3. Zero Trust am Edge & Absicherung von Preview-Deployments

Statisches Hosting ist bei privaten Studio-Dokumenten nur die halbe Miete. Zwei Sicherheitsprinzipien waren beim Vorschalten einer Zero-Trust-Schicht am Edge besonders wichtig:

1. **Zugriffsregeln nach Sichtbarkeitsstufe:** Inhaber-Routen und Kollaborateur-Routen liegen hinter getrennten Identitätsregeln am Edge, kombiniert mit passwortloser Einmal-PIN-Authentifizierung – es gibt keine statischen gemeinsamen Passwörter, die rotiert werden oder abhandenkommen könnten.
2. **Preview-Deployments niemals vergessen:** Statische Hosting-Plattformen erzeugen für Branches und Pull Requests standardmäßig eigene Preview-URLs. Werden Preview-Hostnamen nicht derselben Zero-Trust-Richtlinie unterworfen, entstehen bei Routine-Änderungen schnell unbeabsichtigte Datenlecks.

Eine Infrastruktur, die klein genug ist, um sie an einem Nachmittag vollständig zu prüfen, ist der beste Sicherheitsmultiplikator für Solo-Gründer.

---

## 4. Schlanker öffentlicher Studio-Auftritt

Dieselbe Philosophie galt für die öffentliche Studio-Website: statisches HTML, ein klarer rechtlicher Footer (`Contact`, `Impressum`, `Privacy`), saubere Open-Graph-Metadaten und das konsequente Entfernen dutzender Megabyte ungenutzter Platzhalterbilder vor dem Launch. Keine Tracking-Skripte, kein schwerfälliges CMS und nichts, das man nachts um zwei patchen müsste.

---

## Ausblick

In **Teil 2** dieser Solo-Studio-Reihe wechseln wir von der Dokumentation in die Produktion: der Aufbau einer **Zero-CLI-3D-Asset-Pipeline** mit Blender-Add-on und 1-Klick-Substance-Painter-Installern, damit Artists sich nie wieder von Hand durch Namenskonventionen und Ordnerbäume kämpfen müssen.
