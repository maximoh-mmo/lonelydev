---
id: ashlar1
title: "🦀 Building Ashlar PM in Rust: Multi-Tenant Kanban, Argon2id Auth & Transactional Feedback Triage"
seoTitle: "Building Ashlar PM in Rust Multi Tenant Kanban Argon2id Auth and Transactional Feedback Triage"
date: "2027-01-15"
category: "Software Engineering"
summary: "Introduces Ashlar PM—a self-hosted, multi-tenant project management and feedback triage platform built in Rust (Axum + SQLx + PostgreSQL) and React—covering single-binary SPA serving, blocking-safe Argon2id auth, hashed session cookies, and transactional Kanban workflows."
project: "Ashlar PM"
tags: ["Rust", "Axum", "PostgreSQL", "SQLx", "Security", "Docker"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

Most project management tools sit at one of two extremes: sprawling enterprise suites charging per seat for features a five-person studio never touches, or bare-bones checklists that fall apart the moment player feedback, sprints, and multiple teams enter the picture.

**[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)** is our open, self-hosted answer—a multi-tenant project management, bug tracking, and feedback triage platform written in **Rust (`axum 0.8`, `sqlx 0.8`, `tokio`)** backed by **PostgreSQL**, paired with a lightweight React + Tailwind frontend served straight from the compiled binary.

![Ashlar PM dark brand banner](/images/ashlar/ashlar-banner-dark.jpg)

---

## 1. Single-Binary Deployment with a 3-Stage Docker Build

Operational simplicity was a non-negotiable requirement for a small indie studio. Rather than maintaining separate Nginx, API, and frontend containers, `deploy/Dockerfile` builds a clean three-stage artifact:

1. **`node:22-alpine` (`frontend-builder`):** Runs `npm run typecheck && npm run build` to compile the React/TypeScript SPA.
2. **`rust:bookworm` (`backend-builder`):** Compiles the `ashlar-pm` release binary with SQLx migrations bundled alongside `src/`.
3. **`debian:bookworm-slim` (`runtime`):** Ships only `ca-certificates`, `curl` (for the built-in `HEALTHCHECK` against `/api/v1/health`), the static `/app/static` bundle, and `/usr/local/bin/ashlar-pm`.

Inside Axum, `tower-http`'s `ServeDir` serves the SPA assets directly while `/api/v1/*` handles JSON endpoints—meaning one container plus PostgreSQL is the entire production stack.

---

## 2. Non-Blocking Argon2id & Hashed Session Cookies

Authentication in `backend/src/auth.rs` follows two strict rules: **never block Tokio's async executor on CPU-heavy password hashing**, and **never store raw session tokens in the database**.

Password hashing and verification offload `Argon2id` (`Version::V0x13`) to Tokio's blocking thread pool:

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

When a user logs in, Ashlar generates a 32-byte random token via `OsRng`, sends it to the browser in an `HttpOnly; SameSite=Lax` cookie (`ashlar_session`), and stores only `SHA-256(session_secret ":" raw_token)` in PostgreSQL. If the `sessions` table were ever leaked in a backup, raw cookies cannot be replayed directly.

---

## 3. Tenant-Isolated `AuthUser` Extractor

Every protected Axum route accepts `auth: AuthUser`, implemented via `FromRequestParts<AppState>`. On each request, a single SQL join validates the hashed cookie, checks `s.expires_at > now()`, and resolves both the user and their active organization membership:

```rust
FROM sessions s
INNER JOIN users u ON u.id = s.user_id
INNER JOIN organizations o ON o.id = s.active_organization_id
INNER JOIN organization_members om
    ON om.organization_id = o.id AND om.user_id = u.id
WHERE s.token_hash = $1
  AND s.expires_at > now()
```

Because `auth.organization_id` is resolved from the server-side session rather than trusting client-supplied org IDs in URLs or JSON bodies, every downstream SQL query scopes strictly by `organization_id = $1`.

---

## 4. Transactional Kanban Moves & Feedback Triage

Milestone 1 pairs standard drag-and-drop Kanban columns with a **feedback triage queue** built specifically for game development. Incoming bug reports and playtest notes land in a triage drawer first—keeping the main board calm—before being atomically **collated or promoted** into actionable board cards inside a PostgreSQL transaction so positions, column assignments, and feedback links never drift out of sync.

---

## Up Next

In **Part 2**, we dive into Milestone 2: **transactional sprint burndown snapshots**, a zero-dependency **pure-SVG burndown chart**, token-scoped external feedback intake, and how we hardened IP rate limiting against `X-Forwarded-For` header spoofing.
