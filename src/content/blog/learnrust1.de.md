---
id: learnrust1
title: "🦀 LearnRust bauen: Ein abhängigkeitsfreier, interaktiver Rust-Kurs mit Dual-Mode-Walkthroughs"
seoTitle: "LearnRust bauen Ein abhaengigkeitsfreier interaktiver Rust Kurs mit Dual Mode Walkthroughs"
date: "2027-01-01"
category: "Software Engineering"
summary: "Stellt learnrust.maxheinze.com vor – eine abhängigkeitsfreie interaktive Rust-Lernplattform nach dem Aufbau von The Book plus Bonus-Kapitel zu Async Rust, mit 21 Kapiteln, 112 einklappbaren Einsteiger-Walkthroughs, 84 Quizfragen, 44 Coding-Lab-Aufgaben und 5 Meilenstein-Tests."
project: "LearnRust"
tags: ["Rust", "JavaScript", "EdTech", "Static Sites", "Cloudflare Pages", "UX"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Ich wollte Rust überall weiterlernen können – zu Hause am Rechner, unterwegs, im Zug oder auf dem Gerät, das gerade griffbereit ist –, unabhängig davon, ob dieses Gerät `rustc` lokal installieren und ausführen kann. Diese einfache Anforderung hat das gesamte Projekt geformt: eine leichtgewichtige Website, die überall läuft, den Fortschritt bei Bedarf geräteübergreifend synchronisiert und echten Rust-Code kompiliert, egal was Browser oder Hardware lokal leisten.

**[LearnRust](https://learnrust.maxheinze.com)** bündelt Lektionen, Quizze, Compiler-Praxis und ein Scratchpad in einer schnellen, statischen Web-App – **ohne npm-Abhängigkeiten, ohne Frameworks und ohne Build-Schritt**. Die gesamte Live-Seite liegt in `public/`: schlichtes HTML (`101` Zeilen), CSS (`1.287` Zeilen), Vanilla-JavaScript (`2.147` Zeilen) und strukturierte Kursdaten, direkt ausgeliefert über Cloudflare Pages. Es ist ein unabhängiges Projekt unter MIT-Lizenz: Der Kapitelaufbau ist von *The Rust Programming Language* („The Book“) und das Fix-it-Format von *Rustlings* inspiriert, während alle Lektionen, Quizze und Coding-Lab-Aufgaben eigenständige Inhalte sind.

---

## 1. Kursaufbau: Für zwei Zielgruppen gleichzeitig entwickelt

Eine klassische Falle bei Programmierkursen ist das Tempo: Schreibt man für komplette Einsteiger, überfliegen erfahrene Entwickler ungeduldig; schreibt man für Profis, prallen Neulinge in Kapitel 4 gegen die Ownership-Wand.

Um beide ohne doppelte Website abzuholen, folgt LearnRust den 20 Kapiteln von *The Book* plus einem Bonus-**Kapitel 21 zu Async Rust**, aufgeteilt in 5 aufeinander aufbauende Teile:

* **21 Kapitel (112 Abschnitte):** Jeder Abschnitt kombiniert eine kompakte, schnell erfassbare Zusammenfassung und fokussierte Codebeispiele mit einem einklappbaren **Einsteiger-Walkthrough**.
* **Concise- vs. Guided-Modus:** Walkthroughs bleiben für Erfahrene standardmäßig eingeklappt (**Concise**-Modus) oder lassen sich für Einsteiger gesammelt öffnen (**Guided**-Modus) – so stehen **112 Einsteiger-Walkthroughs** bereit, wenn man sie braucht, und stören nicht, wenn man sie überspringen will.
* **84 Quizfragen zur Festigung:** Vier pro Kapitel, mit sofortiger Erklärung und Punktestand.
* **44 Coding-Lab-Aufgaben im Browser:** 21 Hauptübungen plus 23 Zusatzaufgaben mit echten `rustc`-Diagnosen, schrittweisen Hinweisen, Fehlercode-Coaching und aufdeckbaren Lösungen. Aufgaben laufen entweder im Output-Check-Modus (`run`, prüft die erwartete `stdout`-Ausgabe) oder im Testmodus (`test`, kompiliert mit `--test` für `#[test]`-Assertions).
* **5 Meilenstein-Tests:** Kumulative Wissenschecks nach den Kapiteln 4, 8, 12, 16 und 20.

Jedes Kapitel folgt demselben klaren Ablauf: **Lektion → Quiz → Coding Lab → Zusammenfassung → Weiter**. Der Fortschritt wird automatisch in `localStorage` gespeichert, ergänzt durch ein **JSON-Export/Import**-Backup mit einem Klick.

---

## 2. Navigation, die nicht im Weg steht

Lange technische Kurse stehen und fallen mit dem Lesekomfort. LearnRust hält das UI bewusst ruhig:

* **Einklappbare Breadcrumb-Fortschrittsleiste:** Die Kurs-Sidebar lässt sich auf eine schmale vertikale Fortschrittsleiste reduzieren, während **Reference & Cheatsheet** sowie das **Rust Scratchpad** direkt erreichbar bleiben.
* **Dark- & Light-Theme:** Beide Themes halten Codeblöcke und Compiler-Ausgaben sauber lesbar, ohne externe Font- oder Icon-CDNs nachzuladen.
* **Standardmäßig ohne Tracking:** Keine Analyse-Skripte, kein Kontozwang und direkte Links zu `Impressum` sowie `Datenschutz / Privacy` im Footer.

---

## 3. Ein kleines Detail mit großer Wirkung: Rust-bewusstes Trennen von Key Takeaways

Einer meiner liebsten kleinen Bugfixes entstand im Satz-Splitter für die **Key Takeaways**. Naives Trennen an `.`, `?` und `!` zerlegt echte Rust-Zusammenfassungen zuverlässig:

* Abkürzungen wie `e.g.` reißen Sätze mitten entzwei.
* Ellipsen (`...`) erzeugen leere Aufzählungsfragmente.
* Inline-Rust-Syntax – Makros wie `println!`, `vec!` und der `?`-Operator zur Fehlerweiterleitung – sieht für eine simple Regex wie ein Satzende aus.

Indem Ellipsen, typische Abkürzungen und Inline-`?`/`!`-Tokens vor dem Trennen geschützt werden, bleiben die Takeaways in allen 112 Abschnitten sauber lesbar – ganz ohne NLP-Bibliothek oder manuelles Umschreiben der Kursdaten.

---

## Wie es weitergeht

In **Teil 2** geht es um die Laufzeit- und Sicherheitsarchitektur von `learnrust.maxheinze.com`: wie eine statische Seite echten Rust-Code sicher über `play.rust-lang.org` kompiliert, Compiler-Fehler von Laufzeit-`stderr` trennt, eine strenge `Content-Security-Policy` durchsetzt und optionalen Geräte-Sync über **Cloudflare Pages Functions + D1** ergänzt.
