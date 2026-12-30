---
id: learnrust2
title: "🔐 Rust sicher in einer statischen Seite ausführen: Playground-Fallback, strenge CSP & abhängigkeitsfreier D1-Sync"
seoTitle: "Rust sicher in einer statischen Seite ausfuehren Playground Fallback strenge CSP und abhaengigkeitsfreier D1 Sync"
date: "2027-01-04"
category: "Software Engineering"
summary: "Einblick in die Laufzeit- und Sicherheitsarchitektur von learnrust.maxheinze.com: duale Ausführung per lokalem rustc oder Rust Playground API, stderr-Trennung, strenge CSP-Header und optionaler Sync mit Cloudflare Pages Functions + D1 sowie Web Crypto PBKDF2-SHA256."
project: "LearnRust"
tags: ["Rust", "Security", "Cloudflare Pages", "Cloudflare D1", "CSP", "JavaScript"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Da hinter LearnRust das Ziel stand, auf jedem Gerät lernen zu können – zu Hause, unterwegs oder im Zug –, musste die Seite zwei Probleme sauber lösen: **echten Rust-Code kompilieren, auch wenn Browser oder Gerät keine lokale Toolchain haben**, und **Fortschritt geräteübergreifend synchronisieren, ohne ein schweres Backend zu betreiben**.

Ein interaktiver Programmierkurs bringt zudem von Haus aus ein heikles Feature mit: Er lädt beliebige Besucher aus dem Internet ein, bei fremdem Code auf **Compile & Run** zu klicken. `rustc` ungesandboxed auf dem eigenen Server auszuführen, kommt für eine öffentliche Seite nicht infrage – gleichzeitig schätzen Offline-Lernende schnelle lokale Kompilierung.

**[LearnRust](https://learnrust.maxheinze.com)** löst beides sauber mit einem **dualen Compiler-Backend**, strengen Sicherheits-Headern und einer optionalen, abhängigkeitsfreien Sync-Schicht auf **Cloudflare Pages Functions + D1**.

---

## 1. Lokales `rustc` offline, Rust Playground API in Produktion

Läuft die Seite lokal über `node server.js`, ruft LearnRust `rustc` (`--edition 2021`, plus `--test` für Testaufgaben) in einem temporären Verzeichnis auf – mit **12 s Compile-Timeout**, **5 s Laufzeit-Timeout** und **64 KB Output-Kappung**. Entscheidend ist die automatische Host-Prüfung:

```js
const HOST = process.env.HOST || '127.0.0.1';
const IS_LOCAL_HOST = HOST === '127.0.0.1' || HOST === 'localhost' || HOST === '::1';
const ALLOW_LOCAL_RUN = process.env.ALLOW_LOCAL_RUN === '1' || IS_LOCAL_HOST;
```

Wird der Server an ein Nicht-Localhost-Interface gebunden, schaltet sich die lokale Ausführung automatisch ab. Auf Cloudflare Pages – oder falls der lokale Runner während einer Sitzung verschwindet – wechselt `executeRust()` nahtlos zur offiziellen API **`https://play.rust-lang.org/execute`**. Kein Risiko beliebiger Code-Ausführung auf eigener Infrastruktur, aber echte Compiler-Diagnosen in jedem Browser.

Der Client-Wrapper (`runViaPlayground()`) ergänzt praxistaugliche Schutzplanken für die öffentliche API:

* **900 ms clientseitiges Throttling** (`lastPlaygroundRunAt`) gegen versehentliche Doppelklick-Salven.
* **20 s `AbortController`-Timeout** mit klaren Meldungen bei Netzwerkfehlern und HTTP-`429`-Rate-Limits.
* **Extraktion von Fehlercodes** (`error[E\d{4}]`), damit das Fehlercode-Coaching in beiden Backends identisch funktioniert.

---

## 2. Compiler-Diagnosen sauber von Laufzeit-`stderr` trennen

Die Rust Playground API fasst Cargos Build-Ausgaben und die Programm-`stderr` in einem einzigen String zusammen. Kippt man das roh in den Output-Bereich, können Lernende kaum erkennen, ob ihr Code gar nicht erst kompiliert hat oder zur Laufzeit abgestürzt ist.

`splitPlaygroundStderr()` trennt den Stream genau an Cargos `Running ...`-Markierung:

```js
const runningIdx = lines.findIndex((line) =>
  /^\s*Running\s+(?:`[^`]+`|unittests\b|tests\/|.*\([^)]+\))/.test(line)
);
```

* Fehlt eine `Running`-Zeile, wurde die Kompilierung nie abgeschlossen – `Compiling playground`-Rauschen wird entfernt und der Rest als Compiler-Fehler angezeigt.
* Ist `Running` vorhanden, landen die Zeilen davor (ohne `Compiling`/`Finished`) in `compileWarnings` und alles danach in `runtimeStderr`.

Ein 25-zeiliger Helfer – und schon fühlen sich Browser-Übungen fast genauso an wie im lokalen Terminal.

---

## 3. Strenge statische Sicherheits-Header

Da LearnRust weder externe Skripte noch Fonts oder Analyse-Dienste lädt, kann `public/_headers` den Browser konsequent absichern:

```text
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://play.rust-lang.org; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'
```

Das einzige erlaubte externe Ziel in `connect-src` ist `https://play.rust-lang.org`.

---

## 4. Optionaler Geräte-Sync mit Cloudflare Pages Functions + D1

Besucher können LearnRust dauerhaft mit `localStorage` und JSON-Backups nutzen. Für optionalen Geräte-Sync ergänzt `functions/api/*` ein schlankes Serverless-Backend auf **Cloudflare D1 (SQLite)** mit zwei Tabellen (`users` und `sessions`, verknüpft per `ON DELETE CASCADE`).

Selbst für ein optionales Lernfortschritts-Konto hält sich `lib/cf-auth.js` mit der reinen **Web Crypto API** an solide Grundlagen:

* **PBKDF2-SHA256-Passworthashing** mit `100.000` Iterationen und zufälligem 16-Byte-Salt pro Nutzer.
* **Zeitkonstanter Hex-Vergleich** (`timingSafeEqualHex`) beim Login.
* **Eingabe- & Größenlimits:** mindestens 8 Zeichen lange Passwörter, strenge Prüfung für `3–24` Zeichen lange Kleinbuchstaben-Benutzernamen sowie eine **128-KB**-Obergrenze für synchronisiertes JSON (sonst `HTTP 413`).
* **30-Tage-Session-Ablauf & Bereinigung:** `getAuthSession()` lehnt abgelaufene Sessions ab und löscht sie; `pruneExpiredSessions()` räumt alte Einträge bei Login und Registrierung mit auf.
* **Saubere Kontolöschung:** `DELETE /api/auth/account` entfernt Sessions und Nutzerkonto atomar über `env.DB.batch([...])`.

---

## Fazit

LearnRust zeigt, dass man weder ein schweres Framework noch einen Container-Cluster oder einen SaaS-Auth-Dienst braucht, um ein wirklich nützliches Entwickler-Tool auszuliefern. Ein paar sauber strukturierte statische Dateien, respektvolle Nutzung der Rust Playground API, strenge Header und ein winziges optionales D1-Backend halten die Wartung nahe null – und geben Lernenden einen ruhigen Ort, um sich mit dem Borrow Checker anzulegen.

Im nächsten Beitrag geht es wieder kurz zurück zu **Achi** für den finalen Pre-Launch-Sprint – rund um App-Store-Compliance, neustartsicheres Ad-Pacing und den Schritt hin zu einem Ein-Personen-Indie-Studio in Deutschland.
