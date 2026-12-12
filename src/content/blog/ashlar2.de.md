---
id: ashlar2
title: "📈 Sprints, abhängigkeitsfreie SVG-Burndown-Charts & gehärtetes Public-Intake-Rate-Limiting"
seoTitle: "Sprints abhaengigkeitsfreie SVG Burndown Charts und gehaertetes Public Intake Rate Limiting"
date: "2027-01-18"
category: "Software Engineering"
summary: "Beleuchtet Ashlar PM Meilenstein 2: transaktionale Sprint-Burndown-Snapshots, ein abhängigkeitsfreies React-SVG-Burndown-Diagramm, token-gescoptes externes Feedback-Intake, eine lokale Demo-Sandbox und Härtung gegen X-Forwarded-For-Spoofing."
project: "Ashlar PM"
tags: ["Rust", "Axum", "PostgreSQL", "SVG", "Rate Limiting", "Security"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Kanban-Boards sind ideal für kontinuierlichen Fluss, aber Meilensteine und Playtest-Builds profitieren nach wie vor von zeitlich begrenzten **Sprints**, ehrlicher Fortschrittstransparenz und einem sauberen Trichter für externe Bug-Meldungen.

In Meilenstein 2 von **[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)** kamen Sprint-Planung, tägliches Burndown-Tracking, eine externe Feedback-Intake-API und eine per Flag zuschaltbare lokale Demo-Sandbox hinzu – und beim Sicherheits-Review fiel eine klassische Reverse-Proxy-Schwachstelle im Rate-Limiting auf.

---

## 1. Transaktionale Burndown-Snapshots & reines SVG-Rendering

Wann immer eine Karte in eine Done-Spalte hinein- oder herauswandert – oder archiviert bzw. zwischen Sprints verschoben wird –, berechnet Ashlar den aktiven Sprint-Snapshot innerhalb **derselben SQL-Transaktion** neu (`recalculate_active_sprint_snapshot`). So bleiben verbleibende Story-Points und Kartenanzahlen stets exakt synchron ohne Verzögerung durch Hintergrund-Cronjobs.

Im Frontend rendert `BurndownChart.tsx` statt einer 200-KB-Diagrammbibliothek ein responsives, theme-fähiges **reines `<svg>`-Diagramm** mit sofortigem Umschalten zwischen Punkten und Kartenanzahl:

```tsx
const idealPointsAttr = idealValues
  .map((val, idx) => `${xAt(idx).toFixed(1)},${yAt(val).toFixed(1)}`)
  .join(' ');

const actualPointsAttr = actualCoords
  .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
  .join(' ');
```

Zwei `<polyline>`-Elemente, native SVG-`<title>`-Tooltips auf jedem Snapshot-`<circle>` und Tailwind-Klassen für Hell-/Dunkelmodus ergeben eine gestochen scharfe, abhängigkeitsfreie Burndown-Ansicht in unter 230 Zeilen TypeScript.

---

## 2. Sliding-Window-Rate-Limiting & Schutz vor Header-Spoofing (`afba434`)

Meilenstein 2 führte außerdem **Board-Intake-Tokens** ein, damit In-Game-Bug-Reporter oder Website-Formulare externes Feedback direkt in die Triage-Warteschlange eines Boards senden können, ohne eine Benutzersession zu halten.

Da ein Intake-Endpunkt öffentlich erreichbar ist, implementiert `backend/src/rate_limit.rs` einen leichtgewichtigen In-Memory-Sliding-Window-Limiter (`IntakeRateLimiter`) auf Basis von `VecDeque<Instant>` pro Schlüssel samt automatischer Bereinigung veralteter Buckets ab 2.048 Einträgen.

Bei der Härtung (`afba434`) fiel jedoch eine tückische Sicherheitslücke auf: Die erste Fassung von `extract_client_ip()` las bedingungslos `X-Forwarded-For` und `X-Real-IP`. Läuft Ashlar direkt ohne vorgeschalteten Reverse Proxy, der Client-Header überschreibt, könnte ein Angreifer das IP-Rate-Limit trivial umgehen, indem er bei jedem Request einen neuen gefälschten `X-Forwarded-For`-Header mitschickt!

Der Fix reicht echte TCP-Peer-Adressen über `app.into_make_service_with_connect_info::<SocketAddr>()` in Axum hinein und vertraut Proxy-Headern nur noch bei explizitem Opt-in `TRUST_PROXY_HEADERS=true` (Standard: `false`):

```rust
fn extract_client_ip(
    headers: &HeaderMap,
    peer: Option<SocketAddr>,
    trust_proxy_headers: bool,
) -> String {
    if trust_proxy_headers {
        if let Some(xff) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
            if let Some(first) = xff.split(',').next().map(str::trim).filter(|s| !s.is_empty()) {
                return first.to_string();
            }
        }
        if let Some(real_ip) = headers.get("x-real-ip").and_then(|v| v.to_str().ok()) {
            let trimmed = real_ip.trim();
            if !trimmed.is_empty() {
                return trimmed.to_string();
            }
        }
    }
    if let Some(addr) = peer {
        return addr.ip().to_string();
    }
    "local".to_string()
}
```

Derselbe Commit begrenzte Sprint-Laufzeiten auf `MAX_SPRINT_DURATION_DAYS = 365` (gegen ausufernde Tagesreihen durch absurde Datumsbereiche) und ergänzte einen Regressionstest gegen gefälschte Header.

---

## 3. Sichere Opt-in-Demo-Sandbox

Für schnelles lokales Ausprobieren legt `SEED_DEMO_DATA=true` einen isolierten Demo-Workspace (`ashlar@example.com`) mit realistischen Studio-Karten und einem gezielten Reset-Button an.

Damit niemand versehentlich eine frühere Sandbox-Datenbank produktiv schaltet, prüft der Server beim Start mit `SEED_DEMO_DATA=false`, ob noch ein Demo-Konto in der Datenbank existiert, und protokolliert eine deutliche Warnung.

---

## Ausblick

In **Teil 3** skalieren wir von einzelnen Team-Boards auf vollständige **mandantenfähige Organisationen, Teams, vertrauliche Boards, benutzerdefinierte Felder und Subtasks** – und beleuchten zwei echte RBAC-Eskalationslücken, die vor dem Merge geschlossen wurden.
