---
id: ggg1
title: "🏛️ Preparing a One-Person Studio in Germany: Simple, Secure Documentation Without Enterprise Bloat"
seoTitle: "Preparing a One Person Studio in Germany Simple Secure Documentation Without Enterprise Bloat"
date: "2027-01-04"
category: "Software Engineering"
summary: "Explores the architectural principles behind building a low-cost, static, zero-trust documentation hub for a one-person indie studio in Germany—separating owner-only governance from collaborator-safe engineering standards without fragile SaaS sprawl."
project: "Grumpy Git Games"
tags: ["Architecture", "Security", "Zero Trust", "Static Sites", "Solo Studio", "Germany"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

When you start preparing a **one-person indie game studio in Germany**, you quickly discover a paradox: you are a team of one today, yet you need real operational structure from day one. Legal obligations, tax governance, engineering standards, release checklists, and future contractor onboarding all belong in written documentation—but you cannot justify paying enterprise per-seat fees or babysitting fragile wiki servers.

For **Grumpy Git Games**, I wanted documentation infrastructure built around three strict constraints: **boring simplicity, near-zero recurring cost, and defense-in-depth security** so that working with external collaborators later can never accidentally expose owner-only business records.

---

## 1. Draw the Trust Boundary at the Repository Level

The easiest mistake small studios make is dumping everything—tax notes, contractor agreements, art guidelines, and game design docs—into a single shared workspace and relying on page-level permissions to keep sensitive material hidden. One misclicked share toggle or misconfigured role leaks everything.

Instead, I split studio knowledge into **strictly separated visibility tiers at the Git repository boundary**:

* **Owner-Only Governance:** Company operations, German legal/tax baselines, compliance records, and financial checklists live in a dedicated private repository that external collaborators are never invited to.
* **Collaborator-Safe Engineering Standards:** Coding conventions, 3D asset pipelines, store certification guides, and release checklists live in a separate studio playbook repository.
* **Project Documentation:** Individual game repos hold only the technical and design documentation relevant to that title.

When your trust boundary matches your repository boundary, access control becomes structural rather than behavioral.

---

## 2. Static Compilation Beats Live Wiki Servers

Rather than running a stateful database-backed wiki that requires patching, backups, and plugin maintenance, a central documentation hub can be **compiled statically from Markdown** across those repositories on every push:

* **Multi-Pass Validation Before Publish:** A build pipeline fetches each registered source, validates internal links and frontmatter metadata, enforces visibility-tier path rules, and checks that no tokens or stray credentials appear in generated output—failing the build *before* anything deploys.
* **Fast, Portable Output:** Because the output is plain HTML, CSS, and pre-indexed client-side search (`Ctrl+K`), hosting costs stay effectively zero while remaining readable even offline from a local build artifact.
* **Automated Push-to-Publish:** Each source repo simply dispatches a rebuild notification when its `docs/` directory changes, keeping the hub continuously up to date without manual copying.

---

## 3. Edge Zero Trust & Preview Lockdown

Static hosting is only half of the picture when private studio docs are involved. Two security principles mattered most when putting a static hub behind an edge Zero Trust layer:

1. **Enforce Access Policies by Visibility Tier:** Owner-only routes and collaborator routes sit behind distinct identity rules at the edge, paired with passwordless One-Time PIN authentication so there are no static shared passwords to rotate or leak.
2. **Never Forget Preview Deployments:** Static hosting platforms routinely generate unguessable-looking preview URLs for branches and pull requests. Locking down preview hostnames under the same Zero Trust policy—and treating preview URLs as untrusted unless explicitly gated—prevents accidental public exposure during routine development.

Keeping infrastructure small enough to audit in a single afternoon is the best security multiplier a solo founder has.

---

## 4. Keeping the Public Studio Footprint Minimal

The same philosophy carried straight over to the public studio website: static HTML, minimal legal footer (`Contact`, `Impressum`, `Privacy`), clean Open Graph metadata, and stripping megabytes of unused placeholder assets before launch. No tracking scripts, no heavy CMS, and nothing to patch at 2 AM.

---

## Up Next

In **Part 2** of this solo-studio series, we move from documentation to production: building a **zero-CLI 3D asset pipeline** with a Blender add-on and 1-click Substance Painter plugin installers so artists never have to fight naming conventions or folder trees by hand.
