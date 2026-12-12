---
id: achi4
title: "📱 Bereit für den Release: App-Store-Compliance, neustartsicheres Ad-Pacing & Vorbereitung eines Solo-Studios in Deutschland"
seoTitle: "Bereit fuer den Release App Store Compliance neustartsicheres Ad Pacing und Vorbereitung eines Solo Studios in Deutschland"
date: "2027-01-01"
category: "Game Dev"
summary: "Begleitet den finalen Engineering-Sprint, der Achi vom spielbaren Prototyp zum store-fähigen Mobile-Build macht – Offline-Pflichtangaben, IAP-Wiederherstellung, neustartsicheres Ad-Pacing, responsives Querformat-Reflow und den Aufbau eines Ein-Personen-Indie-Studios in Deutschland."
project: "Achi"
tags: ["Godot 4", "Mobile", "App Store Compliance", "UX", "Solo Studio", "Germany"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Ein Spiel spielbar zu machen, ist die spaßige 80-%-Strecke. Es so aufzubereiten, dass es durch die Prüfung von Apple App Store und Google Play kommt – und als Solo-Entwickler in Deutschland rechtlich sauber dasteht –, ist der Teil, in dem die eigentlichen Randfälle warten.

Nach Abschluss von **Achis** Bitboard-KI, dem farbenblindheitsfreundlichen Vektor-Renderer und dem prozeduralen PCM-Audio habe ich einen fokussierten letzten Sprint in jene unscheinbaren Systeme investiert, die einen Prototyp von einem veröffentlichungsreifen Produkt trennen – und gleichzeitig die Grundlage für den Betrieb unter einer eigenen Solo-Studio-Identität (**Grumpy Git Games**) vorbereitet.

---

## 1. Store-Zertifizierung & deutsche Pflichtangaben offline nutzbar

App-Store-Prüfer testen Builds regelmäßig im Flugmodus, und kommerzielle Software in Deutschland unterliegt klaren gesetzlichen Informationspflichten (*Impressum* und *Datenschutzerklärung*). Sich ausschließlich auf externe Weblinks zu verlassen, schafft unnötige Fehlerquellen, sobald ein Gerät offline ist oder eine Review-Sandbox Weiterleitungen blockiert.

Um Compliance einfach und robust zu halten:

* **Offline-Rechtsansichten:** Eine offline lesbare Zusammenfassung von Impressum und Datenschutz wurde direkt in den Einstellungsbereich der App integriert (ergänzend zu externen Links), sodass Pflichtangaben auch ohne Netzverbindung zugänglich bleiben.
* **IAP-Wiederherstellung & Audio-Mute:** Ein expliziter „Käufe wiederherstellen“-Flow (ein häufiger Ablehnungsgrund im App Store bei nicht verbrauchbaren Freischaltungen wie Werbefreiheit oder Design-Paketen) wurde zusammen mit einem persistenten globalen Stummschalter umgesetzt.
* **Export-Presets & Studio-Identität:** Release-Export-Presets wurden standardisiert und Bundle-IDs sowie Branding einheitlich auf die neue Solo-Studio-Identität umgestellt, damit künftige Titel eine gemeinsame, saubere Veröffentlichungs-Pipeline teilen.

---

## 2. Faires, neustartsicheres Ad-Pacing

Wenn ein kostenloser Mobile-Titel optionale Rewarded Ads oder zurückhaltendes Interstitial-Pacing nutzt, verdient die Monetarisierungsschicht dieselbe Sorgfalt wie das Gameplay statt lose angeflanschter Callbacks. Im echten Gerätetest fielen sofort drei Schwachstellen auf:

1. **Der Force-Quit-Bypass:** Liegen Match-Zähler oder Cooldown-Timer nur im Arbeitsspeicher, lässt sich das Interstitial-Pacing durch bloßes Schließen und Neustarten der App zurücksetzen. Das persistente Speichern des Pacing-Zustands über die Save-Schicht schließt diese Lücke und hält Cooldowns fair und berechenbar.
2. **Echte Vollbild-Übernahme & explizites Schließen:** Frühe simulierte Ad-Overlays blockierten weder Eingaben auf dem dahinterliegenden Spielfeld noch erzwangen sie ein explizites manuelles Schließen. Der Umbau zu echten Vollbild-Modals mit klarem Schließ-Zustand verhinderte Fehlklicks und glich das Testverhalten realen SDK-Lebenszyklen an.
3. **Layout-stabiler Footer-Bereich:** Ein fest reservierter Banner-Bereich, entkoppelt vom symmetrischen `640 × 640`-Spielfeldlayout, verhindert, dass sich Bedienelemente mitten im Tippen verschieben, wenn Werbung lädt oder per IAP entfernt wird.

---

## 3. Querformat-Reflow & eine subtile GDScript-Closure-Falle

Zwei abschließende Feinschliffe zeigten einmal mehr, warum automatisierte Tests und Tests in beiden Bildschirmausrichtungen selbst bei einem kompakten Brettspiel Gold wert sind:

* **Responsives Querformat-Reflow:** Während das Hauptspielfeld bereits sauber zwischen Hoch- und Querformat skalierte, wirkten Match-Setup und Modaldialoge auf breiten, flachen Displays noch gedrängt. Ein zweispaltiges Querformat-Reflow für Setup-Steuerelemente und sauber begrenzte Modalgrößen machten die Bedienung auch auf kompakten Smartphones angenehm.
* **GDScript-Lambda-Captures in Tests:** Beim Ausbau von Unit-Tests für Ad- und Session-Callbacks sahen Assertions in anonymen Lambdas unerwartet veraltete Zählerstände. In GDScript 4 erfassen Lambdas primitive Variablen per Wert – das Ändern eines lokalen `int` oder `bool` im Callback wirkt sich also nie auf den äußeren Test-Scope aus. Ein leichtgewichtiger Referenz-Container (etwa ein `Dictionary`) löste das Problem im Test-Harness sauber, ohne Produktionscode zu belasten.

---

## 4. Vom Hobbyprojekt zum Ein-Personen-Studio in Deutschland

Die Release-Vorbereitung von **Achi** machte eines deutlich: Schon ein einziger kleiner kommerzieller Titel bringt in Deutschland spürbaren organisatorischen und technischen Aufwand mit sich – rechtliche Trennung, saubere Asset-Pipelines, reproduzierbare Dokumentation und GoBD-konforme Buchführung.

Statt Tabellenkalkulationen und kostenpflichtige SaaS-Abos stückweise zusammenzukleben, habe ich mir bewusst Zeit genommen, ein **einfaches, prüfbares und sicherheitsorientiertes Studio-Fundament** für **Grumpy Git Games** zu entwerfen.

In den nächsten drei Beiträgen teile ich die übergeordneten Architektur- und Engineering-Prinzipien hinter dieser Solo-Studio-Infrastruktur in Deutschland – beginnend damit, wie man einen Zero-Trust-Dokumentations-Hub ohne Enterprise-Ballast aufbaut.
