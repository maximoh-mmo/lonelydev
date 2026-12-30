---
id: learnrust2
title: "🔐 Running Rust Safely in a Static Site: Playground Fallback, Strict CSP & Zero-Dependency D1 Sync"
seoTitle: "Running Rust Safely in a Static Site Playground Fallback Strict CSP and Zero Dependency D1 Sync"
date: "2027-01-04"
category: "Software Engineering"
summary: "Deep dive into learnrust.maxheinze.com's runtime and security architecture: dual local rustc / Rust Playground execution, stderr parsing, strict CSP headers, and optional Cloudflare Pages Functions + D1 sync using Web Crypto PBKDF2-SHA256."
project: "LearnRust"
tags: ["Rust", "Security", "Cloudflare Pages", "Cloudflare D1", "CSP", "JavaScript"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

Because the whole goal behind LearnRust was learning on any device—at home, away, or on a train—it had to solve two problems cleanly: **compiling real Rust even when the browser or device has no local toolchain**, and **syncing progress across devices without running a heavy backend**.

An interactive programming course also has one scary feature by design: it invites strangers on the internet to click **Compile & Run** on arbitrary code. Running `rustc` unsandboxed on your own server is a non-starter for a public site, yet offline learners still appreciate fast local compilation.

**[LearnRust](https://learnrust.maxheinze.com)** handles both cases cleanly with a **dual compiler backend**, strict static security headers, and an optional zero-dependency sync layer on **Cloudflare Pages Functions + D1**.

---

## 1. Local `rustc` Offline, Rust Playground API in Production

When running locally via `node server.js`, LearnRust executes `rustc` (`--edition 2021`, plus `--test` for test-driven tasks) inside a temporary directory with a **12s compile timeout**, a **5s run timeout**, and **64 KB output truncation**. Crucially, local execution is gated behind host checks:

```js
const HOST = process.env.HOST || '127.0.0.1';
const IS_LOCAL_HOST = HOST === '127.0.0.1' || HOST === 'localhost' || HOST === '::1';
const ALLOW_LOCAL_RUN = process.env.ALLOW_LOCAL_RUN === '1' || IS_LOCAL_HOST;
```

Bind the server to a non-localhost interface and local execution turns itself off automatically. When hosted statically on Cloudflare Pages—or if the local runner disappears mid-session—`executeRust()` falls back seamlessly to the official **`https://play.rust-lang.org/execute`** endpoint. Zero arbitrary-code risk on my infrastructure, real compiler diagnostics in every browser.

The client wrapper (`runViaPlayground()`) adds practical guardrails around the public API:

* **900 ms client-side throttle** (`lastPlaygroundRunAt`) to avoid accidental double-click bursts.
* **20 s `AbortController` timeout** with explicit messages for network errors and HTTP `429` rate limits.
* **Compiler error-code extraction** (`error[E\d{4}]`) so error-code coaching works identically on both backends.

---

## 2. Separating Compiler Diagnostics from Runtime `stderr`

The Rust Playground API merges Cargo's build messages and program `stderr` into one string. If you dump that raw into the output pane, students cannot tell whether their code failed to compile or panicked at runtime.

`splitPlaygroundStderr()` splits the stream at Cargo's `Running ...` marker:

```js
const runningIdx = lines.findIndex((line) =>
  /^\s*Running\s+(?:`[^`]+`|unittests\b|tests\/|.*\([^)]+\))/.test(line)
);
```

* If no `Running` line exists, compilation never finished—`Compiling playground` noise is stripped and the remainder is shown as compiler errors.
* If `Running` is present, everything before it (minus `Compiling`/`Finished` lines) becomes `compileWarnings`, and everything after it becomes `runtimeStderr`.

It is a 25-line helper, and it makes browser-compiled exercises feel indistinguishable from a local terminal.

---

## 3. Strict Static Security Headers

Because LearnRust loads no external scripts, fonts, or analytics, its `public/_headers` file can lock down the browser tightly:

```text
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://play.rust-lang.org; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'
```

The only external origin permitted in `connect-src` is `https://play.rust-lang.org`.

---

## 4. Optional Cross-Device Sync with Cloudflare Pages Functions + D1

Visitors can use LearnRust forever with `localStorage` and JSON backups. For optional cross-device sync, `functions/api/*` adds a tiny serverless backend backed by **Cloudflare D1 (SQLite)** with two tables (`users` and `sessions`, linked with `ON DELETE CASCADE`).

Even for an optional study-progress account, `lib/cf-auth.js` sticks to solid fundamentals using only the standard **Web Crypto API**:

* **PBKDF2-SHA256 password hashing** at `100,000` iterations with a random 16-byte per-user salt.
* **Constant-time hex comparison** (`timingSafeEqualHex`) during login verification.
* **Input & payload limits:** 8-character minimum passwords, strict `3–24` char lowercase username validation, and a **128 KB** cap on synced progress JSON (`HTTP 413` if exceeded).
* **30-day session expiry & cleanup:** `getAuthSession()` rejects and deletes expired sessions, and `pruneExpiredSessions()` clears stale rows on login/register.
* **Clean account deletion:** `DELETE /api/auth/account` removes both sessions and user records atomically via `env.DB.batch([...])`.

---

## Wrapping Up

LearnRust is proof that you do not need a heavy framework, a container fleet, or a SaaS auth provider to ship a genuinely useful interactive developer tool. A handful of well-structured static files, respectful use of the Rust Playground API, strict headers, and a tiny optional D1 backend keep maintenance close to zero while giving learners a focused place to fight the borrow checker.

Next up, we return briefly to **Achi** for its final pre-launch sprint—covering store compliance, restart-proof ad pacing, and the jump toward setting up a one-person indie studio in Germany.
