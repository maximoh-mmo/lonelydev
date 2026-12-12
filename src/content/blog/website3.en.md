---
id: website3
title: "⏱️ When GitHub Actions Cron Runs 12 Hours Late: Migrating Scheduled Static Builds to Cloudflare Workers"
seoTitle: "When GitHub Actions Cron Runs 12 Hours Late Migrating Scheduled Static Builds to Cloudflare Workers"
date: "2027-02-01"
category: "Software Engineering"
summary: "Diagnoses why maxheinze.com's GitHub Actions scheduled deploys drifted to 8–12 hour delays even at off-minute cron offsets, replaces the workflow with a cron-only Cloudflare Worker, and documents two subtle Cloudflare gotchas: SUN=1..SAT=7 cron numbering and wrangler deploy wiping dashboard plaintext variables."
project: "Portfolio"
tags: ["Cloudflare Workers", "Cloudflare Pages", "GitHub Actions", "CI/CD", "DevOps", "JavaScript"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

This portfolio publishes dev-blog posts on a Monday/Friday drip-feed schedule by injecting `__BUILD_DATE__` at build time via Vite and filtering `allPosts` against the UTC build date. Because the site is purely static on **Cloudflare Pages**, advancing the publication cutoff simply requires triggering a fresh build on Monday and Friday mornings.

Originally, a GitHub Actions workflow (`scheduled-build.yml`) ran on a cron trigger and posted to Cloudflare Pages' Deploy Hook. By December, however, morning posts were routinely missing until late evening—so I dug into eight months of workflow run telemetry to see what was actually happening.

---

## 1. Eight Months of GitHub Actions Cron Drift

Pulling all 40+ scheduled runs from the GitHub Actions API told an unmistakable story:

* **April – August (`0 9 * * 5`):** Runs fired 40 minutes to 3 hours late.
* **September – October (`0 9 * * 1,5` / `0 7 * * 1,5`):** Delays climbed to **4–7 hours**.
* **November – December (`0 7 * * 1,5` → `43 5 * * 1,5`):** Even after moving off the top of the hour to `05:43 UTC` (`06:43 CET`), runs consistently fired **8 to 12 hours late**—`14:05 UTC` on Friday Dec 4 (+8h 22m), `17:27 UTC` on Monday Nov 30 (+11h 44m), and `17:34 UTC` on Monday Dec 7 (+11h 51m).

GitHub Actions `schedule` events are explicitly best-effort with no timing SLA, and the global Monday/Friday morning backlog affects off-minute schedules (`:43`) almost as heavily as `:00`. On top of that, GitHub silently disables scheduled workflows on public repositories after **60 days without commits**—a ticking trap for any pre-scheduled blog queue.

Worse, looking closely at the old workflow revealed two extra flaws: it ran `npm run translate && npm run build` inside an ephemeral GitHub runner only to discard the output before telling Cloudflare Pages to rebuild from `main`, and it invoked `curl -X POST` without `-f` (`--fail`), meaning HTTP 4xx/5xx responses from Cloudflare would still turn the job green.

---

## 2. Replacing It with a Cron-Only Cloudflare Worker

Since Cloudflare Pages already performs the real build from `main`, the cleanest fix was moving the schedule directly onto **Cloudflare Workers Cron Triggers** in an isolated subdirectory (`workers/scheduled-deploy/` — kept out of the repo root so `wrangler.toml` never interferes with Cloudflare Pages' root build):

```toml
name = "lonelydev"
main = "src/index.js"
compatibility_date = "2026-12-01"

# Cron-only worker: disable the public *.workers.dev HTTP endpoint.
workers_dev = false

[triggers]
# Runs at 05:43 UTC every Monday and Friday (06:43 CET / 07:43 CEST).
# Use MON,FRI instead of 1,5 because Cloudflare numbers Sunday=1..Saturday=7.
crons = ["43 5 * * MON,FRI"]

[observability]
enabled = true
```

The Worker itself exports **only** a `scheduled` handler (no public HTTP `fetch` surface), awaits `triggerDeploy(env)` directly, and throws explicitly if the secret is missing or Cloudflare returns a non-2xx status:

```js
export async function triggerDeploy(env, fetchImpl = fetch) {
  const hookUrl = env?.CLOUDFLARE_DEPLOY_HOOK?.trim();
  if (!hookUrl) {
    throw new Error('Missing CLOUDFLARE_DEPLOY_HOOK secret');
  }

  const response = await fetchImpl(hookUrl, {
    method: 'POST',
    headers: {
      'User-Agent': 'lonelydev-scheduled-deploy-worker',
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(
      `Cloudflare deploy hook failed with HTTP ${response.status}${body ? `: ${body.slice(0, 300)}` : ''}`
    );
  }

  return response;
}

export default {
  async scheduled(controller, env) {
    const scheduledAt = new Date(controller.scheduledTime).toISOString();
    console.log(`Scheduled deploy triggered (${controller.cron}) at ${scheduledAt}`);

    const response = await triggerDeploy(env);
    console.log(`Cloudflare Pages deploy hook accepted (HTTP ${response.status})`);
  },
};
```

Because `triggerDeploy()` accepts an injectable `fetchImpl`, all four edge cases (missing secret, 2xx success, non-2xx error propagation, and the `scheduled` wrapper) run in under 200ms using Node's built-in `node:test` runner with zero external test frameworks.

---

## 3. Two Subtle Cloudflare Gotchas Worth Remembering

Even a 30-line Worker had two genuinely educational edge cases:

### Gotcha 1: Cloudflare Cron Numbers Sunday as `1` (Not `0`)
In POSIX/GitHub Actions cron, `1,5` means Monday and Friday (`0` or `7` = Sunday). In **Cloudflare Workers Cron Triggers**, days of the week are numbered **`1 = Sunday` through `7 = Saturday`**—so blindly copying `43 5 * * 1,5` from GitHub Actions would have deployed on **Sunday and Thursday**! Switching to explicit 3-letter names (`43 5 * * MON,FRI`) eliminates the trap entirely.

### Gotcha 2: `wrangler deploy` Wipes Dashboard Plaintext Variables (But Preserves Secrets)
On our very first live Friday test, the Cron Trigger fired right on time at `05:43 UTC`—and immediately logged `Missing CLOUDFLARE_DEPLOY_HOOK secret`! Why? `CLOUDFLARE_DEPLOY_HOOK` had been added in the dashboard as a **plaintext Variable** rather than a **Secret**. When a subsequent Git push triggered Workers Builds (`wrangler deploy`), Wrangler treated `wrangler.toml`'s `[vars]` (empty) as the source of truth and wiped dashboard-only plaintext variables.

Switching the entry to **Type: `Secret`** fixed both issues at once: secrets are encrypted at rest **and** sticky across every `wrangler deploy`.

---

## Wrapping Up

With `.github/workflows/scheduled-build.yml` retired and the cron-only Worker live in Cloudflare, scheduled builds now stay inside a single platform with exact UTC timing, real failure logs, and zero 60-day inactivity surprises—a small change that keeps the entire dev-blog pipeline quietly doing its job every Monday and Friday morning.
