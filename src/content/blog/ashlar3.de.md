---
id: ashlar3
title: "🔐 Ruhiges mandantenfähiges RBAC: Vertrauliche Boards, eigene Felder & Schutz vor Rechteeskalation"
seoTitle: "Ruhiges mandantenfaehiges RBAC Vertrauliche Boards eigene Felder und Schutz vor Rechteeskalation"
date: "2027-01-22"
category: "Software Engineering"
summary: "Beschreibt Ashlar PM Meilensteine 3 und 4 – Organisationen, Teams, vertrauliche HR-sichere Boards, benutzerdefinierte Kartentypen und Felder, Subtasks – sowie zwei echte RBAC-Sicherheitslücken, die geschlossen wurden: Fail-Open-Team-Löschung und indirekte Admin-Selbsterhöhung."
project: "Ashlar PM"
tags: ["Rust", "PostgreSQL", "RBAC", "Security", "Multi-Tenancy", "Backend"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Echte Studios sind keine flachen Listen identischer Nutzer. Selbst ein überschaubares Team gliedert sich rasch in Engineering, Art, QA und sensible Bereiche (wie Recruiting, Verträge oder HR), die strikt vertraulich bleiben müssen – selbst gegenüber technischen Admins, die nicht Eigentümer der Organisation sind.

Meilensteine 3 und 4 von **[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)** brachten Organisationen, Einladungen, Teams mit Leiter-/Co-Manager-Autonomie, vertrauliche eingeschränkte Boards, Abteilungshierarchien, benutzerdefinierte Kartentypen, board-spezifische Felder und verknüpfte Subtasks. Dabei förderten Sicherheits-Reviews **zwei subtile Autorisierungslücken** zutage.

---

## 1. Deterministischer, existenzverbergender Board-Zugriff

In `backend/src/auth.rs` läuft jede Board-Route durch `ensure_board_access()`:

* Ein Organisations-**`owner`** behält Break-Glass-Sichtbarkeit auf alle Boards seiner Organisation.
* Alle übrigen Benutzer – **einschließlich Org-`admin`s** – erhalten nur Zugriff, wenn `boards.visibility = 'org'` gilt ODER sie einem Team in `board_teams` angehören ODER explizit in `board_members` stehen.
* Unberechtigte Zugriffe liefern **`404 Not Found`** statt `403 Forbidden`, damit niemand ausprobieren kann, ob die UUID eines vertraulichen Boards existiert.

Für Board-Anpassungen (wie eigene Kartentypen oder Zusatzfelder) räumt `ensure_board_manage_access()` nicht nur berechtigten Org-Admins Rechte ein, sondern auch Teamleitern und `can_manage_roster`-Co-Managern von Teams eines eingeschränkten Boards – so kann eine HR-Leitung ihr eigenes Board konfigurieren, ohne organisationsweite Admin-Rechte zu benötigen.

---

## 2. Sicherheitsfix #1: Fail-Open beim Löschen von Teams verhindern (`95cedb1`)

Betrachten wir, was passiert, wenn der Zugriff auf ein vertrauliches Board über eine `board_teams`-Verknüpfungstabelle mit `ON DELETE CASCADE` ausschließlich an ein einziges Team gekoppelt ist:

Löscht ein Admin genau dieses letzte Team, entfernt der Cascade-Delete die letzte `board_teams`-Zeile – und jede naive Abfrage, die „null Einträge in `board_teams`“ als „offen“ interpretiert, würde **still auf Fail-Open kippen** und das private Board organisationsweit sichtbar machen!

In `95cedb1` wurde `delete_team()` in eine Transaktion mit `FOR UPDATE`-Zeilensperre verpackt und lehnt das Löschen mit `409 Conflict` ab, sobald das Team das einzige Zugriffstor eines eingeschränkten Boards ist:

```rust
let is_sole_board_team: bool = sqlx::query_scalar(
    r#"
    SELECT EXISTS(
        SELECT 1
        FROM board_teams bt
        WHERE bt.team_id = $1
          AND bt.organization_id = $2
          AND NOT EXISTS (
              SELECT 1
              FROM board_teams other
              WHERE other.board_id = bt.board_id
                AND other.organization_id = bt.organization_id
                AND other.team_id <> $1
          )
    )
    "#,
)
.bind(team_id)
.bind(auth.organization_id)
.fetch_one(&mut *tx)
.await?;

if is_sole_board_team {
    return Err(AppError::Conflict(
        "cannot delete team because it is the only team granting access to a restricted board; update board access settings first"
            .to_string(),
    ));
}
```

---

## 3. Sicherheitsfix #2: Indirekte Admin-Selbsterhöhung blockieren (`b87f632`)

Vertrauliche Boards legten einen noch raffinierteren indirekten Eskalationspfad offen:

Angenommen, ein Studio besitzt ein **HR-Team**, das Zugriff auf ein vertrauliches **Recruiting-&-HR**-Board gewährt. Ein Engineering-**Admin** kann das Board nicht direkt öffnen – `ensure_board_access()` liefert `404`. **Aber:** Wenn Org-Admins beliebige Mitglieder zu jedem Team hinzufügen dürfen, könnte sich dieser Admin schlicht *selbst* ins HR-Team aufnehmen und das vertrauliche Board damit freischalten!

Commit `b87f632` schloss diese Lücke auf zwei Ebenen:

1. **Team-Freigabeprüfung (`ensure_team_restricted_board_clearance_tx`):** Bevor ein Nicht-Owner Leitung oder Mitglieder eines Teams ändert oder das Team löscht, prüft PostgreSQL, ob der Aufrufer *bereits* Zugriff auf **jedes** mit diesem Team verknüpfte `visibility = 'restricted'`-Board hat. Andernfalls scheitert die Änderung geschlossen mit `403 Forbidden`.
2. **Eingegrenzte Org-Event-Feeds (`list_org_events`):** Fragen Nicht-Owner-Admins `/api/v1/org/events` ab, werden Events mit ihrem Ziel-`board_id` verknüpft (sowohl über `items.board_id` als auch über `board_id` im JSON-Payload), sodass Ereignisse aus unzugänglichen vertraulichen Boards ausgefiltert bleiben.

Dieselbe Konsequenz gilt beim Entfernen von Mitgliedern (`95cedb1`): Das Entfernen eines Teammitglieds löst automatisch offene Kartenzuweisungen und benachrichtigt die Teamleitung per `team.task_unassigned`, während das Verschieben nach Done oder Archivieren veraltete Triage-Hinweise automatisch aufräumt.

---

## Ausblick

In **Teil 4** behandeln wir Meilenstein 5: ein **unveränderliches Kommunikations-Audit-Log**, datenschutzsichere `@mentions` und Watcher, Board-Diskussionen sowie eine Path-Traversal-sichere **`LocalFsStorage`**-Anhangsverwaltung in Rust.
