---
id: achi4
title: "📱 Shipping Ready: App Store Compliance, Anti-Bypass Ad Pacing & Preparing a Solo Studio in Germany"
seoTitle: "Shipping Ready App Store Compliance Anti Bypass Ad Pacing and Preparing a Solo Studio in Germany"
date: "2027-01-01"
category: "Game Dev"
summary: "Covers the final engineering stretch turning Achi from a playable prototype into a store-certifiable mobile build—offline legal disclosures, IAP restore flows, restart-proof ad pacing, responsive landscape reflow, and preparing to operate as a one-person indie studio in Germany."
project: "Achi"
tags: ["Godot 4", "Mobile", "App Store Compliance", "UX", "Solo Studio", "Germany"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

Getting a game playable is the fun 80%. Turning it into something that can pass Apple App Store and Google Play review—and comply with German legal requirements as a solo developer—is where the real edge cases live.

After finishing **Achi's** bitboard AI, colorblind-safe vector renderer, and procedural PCM audio, I spent a focused final sprint on the unglamorous systems that separate a prototype from a shippable release, while also preparing the groundwork to operate under a dedicated solo studio identity (**Grumpy Git Games**).

---

## 1. Store Certification & German Legal Basics Built Offline

Mobile store reviewers test your app in airplane mode, and German commercial software carries strict statutory disclosure requirements (*Impressum* and *Datenschutzerklärung*). Relying solely on external web links creates unnecessary fragility if a device is offline or a review sandbox blocks external redirects.

To keep compliance simple and self-contained:

* **Offline Legal Views:** Bundled an offline-accessible Imprint and Privacy summary directly inside the app's settings flow alongside external links, ensuring legal disclosures remain readable with zero network access.
* **IAP Restore & Audio Mute:** Implemented explicit "Restore Purchases" handling (a frequent App Store rejection trigger for non-consumable unlocks like ad removal or theme packs) alongside a persistent global audio mute toggle.
* **Export Presets & Studio Identity:** Standardized release export presets and migrated bundle identifiers and branding consistently to the new solo studio identity so future titles share one clean publishing pipeline.

---

## 2. Fair, Restart-Proof Ad Pacing

If a free mobile title uses optional rewarded ads or gentle interstitial pacing, the monetization layer still deserves proper systems engineering rather than bolted-on callbacks. Three issues surfaced immediately during real device testing:

1. **The Force-Quit Bypass:** Keeping match counters or cooldown timers purely in memory lets anyone reset interstitial pacing simply by closing and reopening the app. Persisting pacing state cleanly through the save layer closes that loophole while keeping cooldowns fair and predictable.
2. **True Full-Screen Takeover & Explicit Closure:** Early simulated ad overlays did not block underlying board input or enforce explicit manual dismissal. Turning interstitial and rewarded flows into true full-screen modal takeovers with clear manual close states prevented accidental clicks and made testing match real SDK lifecycles.
3. **Zero-Layout-Jump Footer Reservation:** Reserving a dedicated, fixed-height banner zone decoupled from the symmetric `640 × 640` board layout ensures the game never shifts mid-tap when an ad loads or gets removed via IAP.

---

## 3. Landscape Reflow & a Subtle GDScript Closure Gotcha

Two final polish fixes highlighted why automated tests and multi-orientation checks pay for themselves even on a small board game:

* **Responsive Landscape Reflow:** While the main board already scaled cleanly between Portrait and Landscape, Match Setup and modal dialogs still felt cramped on wide short screens. Reflowing setup controls into balanced two-column landscape layouts and clamping modal dimensions fixed usability on compact phones.
* **GDScript Lambda Captures in Tests:** While expanding unit tests for ad and session callbacks, assertions unexpectedly saw stale counter values inside anonymous lambdas. In GDScript 4, lambdas capture primitive variables by value—so mutating a local `int` or `bool` inside a callback never updates the outer test scope. Passing a lightweight reference container (such as a `Dictionary`) fixed the test harness cleanly without polluting production code.

---

## 4. From Hobby Projects to a One-Person Studio in Germany

Wrapping up **Achi's** release prep made one thing obvious: shipping even one small commercial title in Germany introduces real operational overhead—legal separation, clean asset pipelines, reproducible documentation, and GoBD-compliant bookkeeping.

Rather than bolting spreadsheets and paid SaaS subscriptions together piecemeal, I paused to design a **simple, auditable, security-first studio foundation** for **Grumpy Git Games**.

In the next three posts, I'll share the high-level engineering principles behind setting up that solo studio infrastructure in Germany—starting with how to build a zero-trust documentation hub without enterprise bloat.
