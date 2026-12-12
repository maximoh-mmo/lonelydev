---
id: ashlar1
title: "🦀 Ashlar PM in Rust bauen: Mandantenfähiges Kanban, Argon2id-Auth & transaktionale Feedback-Triage"
seoTitle: "Ashlar PM in Rust bauen Mandantenfaehiges Kanban Argon2id Auth und transaktionale Feedback Triage"
date: "2027-01-15"
category: "Software Engineering"
summary: "Stellt Ashlar PM vor – eine selbst gehostete, mandantenfähige Projektmanagement- und Feedback-Triage-Plattform in Rust (Axum + SQLx + PostgreSQL) und React – mit Single-Binary-SPA-Auslieferung, blockierungsfreier Argon2id-Auth, gehashten Session-Cookies und transaktionalen Kanban-Workflows."
project: "Ashlar PM"
tags: ["Rust", "Axum", "PostgreSQL", "SQLx", "Security", "Docker"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Die meisten Projektmanagement-Werkzeuge sitzen an einem von zwei Extremen: überladene Enterprise-Suiten mit Pro-Nutzer-Gebühren für Funktionen, die ein Fünf-Personen-Studio nie anrührt, oder einfache Checklisten, die zusammenbrechen, sobald Spieler-Feedback, Sprints und mehrere Teams ins Spiel kommen.

**[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)** ist unsere offene, selbst gehostete Antwort – eine mandantenfähige Projektmanagement-, Bug-Tracking- und Feedback-Triage-Plattform in **Rust (`axum 0.8`, `sqlx 0.8`, `tokio`)** auf Basis von **PostgreSQL**, gepaart mit einem schlanken React-+-Tailwind-Frontend direkt aus der kompilierten Binary.

![Ashlar PM dunkles Markenbanner](/images/ashlar/ashlar-banner-dark.jpg)

---

## 1. Single-Binary-Deployment mit 3-stufigem Docker-Build

Einfacher Betrieb war für ein kleines Indie-Studio eine Grundbedingung. Statt getrennte Nginx-, API- und Frontend-Container zu pflegen, erzeugt `deploy/Dockerfile` ein klares dreistufiges Artefakt:

1. **`node:22-alpine` (`frontend-builder`):** Führt `npm run typecheck && npm run build` aus, um die React/TypeScript-SPA zu bauen.
2. **`rust:bookworm` (`backend-builder`):** Kompiliert die Release-Binary `ashlar-pm` samt eingebetteten SQLx-Migrationen.
3. **`debian:bookworm-slim` (`runtime`):** Enthält nur noch `ca-certificates`, `curl` (für den eingebauten `HEALTHCHECK` gegen `/api/v1/health`), das statische `/app/static`-Bundle und `/usr/local/bin/ashlar-pm`.

In Axum liefert `tower-http` (`ServeDir`) die SPA-Assets direkt aus, während `/api/v1/*` die JSON-Endpunkte bedient – ein einziger Container plus PostgreSQL bildet damit den gesamten Produktions-Stack.

---

## 2. Nicht-blockierendes Argon2id & gehashte Session-Cookies

Die Authentifizierung in `backend/src/auth.rs` folgt zwei strengen Regeln: **niemals Tokios Async-Executor mit CPU-intensivem Passwort-Hashing blockieren** und **niemals rohe Session-Tokens in der Datenbank ablegen**.

Passwort-Hashing und -Verifikation werden mit `Argon2id` (`Version::V0x13`) auf Tokios Blocking-Threadpool ausgelagert:

```rust
pub async fn hash_password(password: String) -> AppResult<String> {
    tokio::task::spawn_blocking(move || {
        let salt = SaltString::generate(&mut OsRng);
        let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, Params::default());
        argon2
            .hash_password(password.as_bytes(), &salt)
            .map(|h| h.to_string())
            .map_err(|e| AppError::Internal(format!("password hashing failed: {e}")))
    })
    .await
    .map_err(|e| AppError::Internal(format!("password hash task failed: {e}")))?
}
```

Beim Login erzeugt Ashlar ein 32-Byte-Zufallstoken über `OsRng`, sendet es im `HttpOnly; SameSite=Lax`-Cookie (`ashlar_session`) an den Browser und speichert in PostgreSQL ausschließlich `SHA-256(session_secret ":" raw_token)`. Selbst wenn ein Backup der `sessions`-Tabelle abhandenkäme, ließen sich rohe Cookies nicht einfach wiederverwenden.

---

## 3. Mandantenisolierter `AuthUser`-Extractor

Jede geschützte Axum-Route nimmt `auth: AuthUser` über `FromRequestParts<AppState>` entgegen. Bei jedem Request validiert ein einziger SQL-Join das gehashte Cookie, prüft `s.expires_at > now()` und löst Benutzer samt aktiver Organisationsmitgliedschaft auf:

```rust
FROM sessions s
INNER JOIN users u ON u.id = s.user_id
INNER JOIN organizations o ON o.id = s.active_organization_id
INNER JOIN organization_members om
    ON om.organization_id = o.id AND om.user_id = u.id
WHERE s.token_hash = $1
  AND s.expires_at > now()
```

Da `auth.organization_id` serverseitig aus der Session stammt statt clientseitigen Org-IDs in URLs oder JSON-Bodys zu vertrauen, filtert jede nachgelagerte SQL-Abfrage strikt nach `organization_id = $1`.

---

## 4. Transaktionale Kanban-Züge & Feedback-Triage

Meilenstein 1 kombiniert klassische Drag-and-Drop-Kanban-Spalten mit einer **Feedback-Triage-Warteschlange**, zugeschnitten auf die Spieleentwicklung. Eingehende Bug-Meldungen und Playtest-Notizen landen zunächst in einem Triage-Drawer – das hält das Hauptboard ruhig – und werden innerhalb einer PostgreSQL-Transaktion atomar **gebündelt oder zu Board-Karten hochgestuft**, sodass Positionen, Spalten und Feedback-Verknüpfungen niemals auseinanderdriften.

---

## Ausblick

In **Teil 2** geht es um Meilenstein 2: **transaktionale Sprint-Burndown-Snapshots**, ein abhängigkeitsfreies **reines SVG-Burndown-Diagramm**, token-gescopte externe Feedback-Endpunkte und die Absicherung des IP-Rate-Limitings gegen `X-Forwarded-For`-Header-Spoofing.
