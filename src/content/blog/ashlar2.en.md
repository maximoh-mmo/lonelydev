---
id: ashlar2
title: "📈 Sprints, Dependency-Free SVG Burndown Charts & Hardened Public Intake Rate Limiting"
seoTitle: "Sprints Dependency Free SVG Burndown Charts and Hardened Public Intake Rate Limiting"
date: "2027-01-18"
category: "Software Engineering"
summary: "Explores Ashlar PM Milestone 2: transactional sprint burndown snapshots, a zero-dependency React SVG burndown chart, token-scoped external feedback intake, an opt-in local demo sandbox, and hardening against X-Forwarded-For rate-limit spoofing."
project: "Ashlar PM"
tags: ["Rust", "Axum", "PostgreSQL", "SVG", "Rate Limiting", "Security"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

Kanban boards are great for continuous flow, but shipping milestones and playtest builds still benefit from time-boxed **sprints**, honest progress visibility, and a clean funnel for external bug reports.

In Milestone 2 of **[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)**, I added sprint planning, daily burndown tracking, an external feedback intake API, and a one-flag local demo sandbox—while catching a classic reverse-proxy rate-limiting flaw during security review.

---

## 1. Transactional Burndown Snapshots & Pure-SVG Rendering

Whenever an item moves into or out of a done column—or gets archived or reassigned across sprints—Ashlar recalculates the active sprint snapshot inside the **same SQL transaction** (`recalculate_active_sprint_snapshot`). That guarantees daily remaining points and item counts stay consistent with card state without background cron lag.

On the frontend, rather than pulling in a 200 KB charting library for a single line graph, `BurndownChart.tsx` renders a responsive, theme-aware **pure `<svg>` chart** supporting instant toggling between story points and item counts:

```tsx
const idealPointsAttr = idealValues
  .map((val, idx) => `${xAt(idx).toFixed(1)},${yAt(val).toFixed(1)}`)
  .join(' ');

const actualPointsAttr = actualCoords
  .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
  .join(' ');
```

Two `<polyline>` elements, native SVG `<title>` tooltips on each snapshot `<circle>`, and Tailwind dark/light stroke classes produce a crisp, zero-dependency burndown view in under 230 lines of TypeScript.

---

## 2. Sliding-Window Rate Limiting & Defeating Header Spoofing (`afba434`)

Milestone 2 also introduced **board intake tokens** so in-game bug reporters or website contact forms can POST external feedback directly into a board's triage queue without holding a user session.

Because an intake endpoint sits on the public internet, `backend/src/rate_limit.rs` implements a lightweight in-memory sliding-window limiter (`IntakeRateLimiter`) storing per-key `VecDeque<Instant>` timestamps with automatic stale-bucket pruning once the map exceeds 2,048 entries.

During hardening (`afba434`), a subtle security bug jumped out: our first draft of `extract_client_ip()` unconditionally read `X-Forwarded-For` and `X-Real-IP`. If someone deployed Ashlar directly without a reverse proxy stripping client headers, an attacker could trivially bypass per-IP rate limiting by rotating fake `X-Forwarded-For` headers on every request!

The fix wired real TCP peer addresses into Axum (`app.into_make_service_with_connect_info::<SocketAddr>()`) and gated forwarded headers behind an explicit opt-in `TRUST_PROXY_HEADERS=true` flag (default `false`):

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

The same hardening commit capped sprint durations at `MAX_SPRINT_DURATION_DAYS = 365` (preventing runaway day-series generation from absurd date ranges) and added a regression test confirming spoofed headers are ignored when `trust_proxy_headers` is disabled.

---

## 3. Safe Opt-In Local Demo Sandbox

To make evaluating Ashlar effortless, `SEED_DEMO_DATA=true` populates an isolated local demo workspace (`ashlar@example.com`) with realistic game-studio cards and a scoped reset button.

To prevent accidental production footguns, startup also checks whether a previously seeded demo account still lingers in the database when `SEED_DEMO_DATA=false` and logs an explicit warning at boot so nobody unknowingly launches production on a stale sandbox database.

---

## Up Next

In **Part 3**, we scale from single-team boards to full **multi-tenant organizations, teams, confidential boards, custom fields, and subtasks**—and examine two real RBAC privilege-escalation bugs caught and closed during Milestones 3 & 4.
