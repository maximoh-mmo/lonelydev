---
id: ashlar3
title: "🔐 Calm Multi-Tenant RBAC: Confidential Boards, Custom Fields & Blocking Privilege Escalation"
seoTitle: "Calm Multi Tenant RBAC Confidential Boards Custom Fields and Blocking Privilege Escalation"
date: "2027-01-22"
category: "Software Engineering"
summary: "Details Ashlar PM Milestones 3 and 4—multi-user organizations, teams, confidential HR-safe boards, custom item types and fields, subtasks—and two real RBAC security edge cases closed before merge: fail-open team deletion and indirect admin self-escalation."
project: "Ashlar PM"
tags: ["Rust", "PostgreSQL", "RBAC", "Security", "Multi-Tenancy", "Backend"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

Real studios aren't flat lists of identical users. Even a modest team quickly splits into engineering, art, QA, and sensitive operations (like hiring, contracts, or HR) that should stay strictly private—even from non-owner technical admins.

Milestones 3 and 4 of **[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)** added organizations, invites, teams with leader/co-manager autonomy, confidential restricted boards, department hierarchies, custom item types, per-board custom fields, and linked subtasks. Along the way, security reviews surfaced **two subtle authorization flaws** worth sharing.

---

## 1. Deterministic, Existence-Hiding Board Access

In `backend/src/auth.rs`, every board route flows through `ensure_board_access()`:

* An organization **`owner`** retains break-glass visibility across all boards in their org.
* Every other user—**including org `admin`s**—can access a board only if `boards.visibility = 'org'`, OR they belong to a team in `board_teams`, OR they are explicitly listed in `board_members`.
* Unauthorized lookups return **`404 Not Found`** rather than `403 Forbidden`, preventing callers from probing whether a confidential board UUID exists.

For board customization (like adding custom item types or per-board fields), `ensure_board_manage_access()` grants autonomy not only to org admins who have board access, but also to team leaders and `can_manage_roster` co-managers of teams assigned to a restricted board—so an HR lead can customize their own board without needing org-wide admin rights.

---

## 2. Security Fix #1: Preventing Fail-Open Team Deletion (`95cedb1`)

Look closely at what happens when a board's visibility is restricted exclusively to a single team via a `board_teams` join table with `ON DELETE CASCADE`:

If an admin deletes that sole team, the cascade removes the last `board_teams` row—and any naive query that treats "zero rows in `board_teams`" as "unrestricted" would **silently fail open** and expose a private board org-wide!

In `95cedb1`, `delete_team()` was wrapped in a transaction that locks the team row (`FOR UPDATE`) and refuses deletion with `409 Conflict` if the team is the sole access gate on any restricted board:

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

## 3. Security Fix #2: Blocking Indirect Admin Self-Escalation (`b87f632`)

Confidential boards exposed an even sneakier indirect escalation path:

Suppose a studio has an **HR Team** linked to a restricted **Hiring & HR** board. An Engineering **Admin** cannot open that board directly—`ensure_board_access()` returns `404`. **However**, if org admins can add members to any team in the organization, that Engineering Admin could simply add *themselves* to the HR Team and suddenly unlock the restricted board!

Commit `b87f632` closed this at two layers:

1. **Team Clearance Guard (`ensure_team_restricted_board_clearance_tx`):** Before any non-owner caller modifies a team's leadership, roster, or deletes it, PostgreSQL verifies the caller *already* has access to **every** `visibility = 'restricted'` board linked to that team. If not, the mutation fails closed with `403 Forbidden`.
2. **Scoped Organization Event Feeds (`list_org_events`):** Non-owner admins querying `/api/v1/org/events` now join events against their target `board_id` (both via `items.board_id` and JSON payload `board_id`) and filter out any event emitted by a restricted board the caller cannot access.

The same discipline applies to member removal (`95cedb1`): removing a teammate automatically unassigns their open cards and notifies their team leader via `team.task_unassigned`, while moving a card to Done or archiving it automatically clears stale triage alerts.

---

## Up Next

In **Part 4**, we cover Milestone 5: building an **immutable communication audit log**, confidential-safe `@mentions` and watchers, board discussions, and a path-traversal-proof **`LocalFsStorage`** attachment engine in Rust.
