---
id: learnrust1
title: "🦀 Building LearnRust: A Zero-Dependency Interactive Rust Course with Dual-Mode Walkthroughs"
seoTitle: "Building LearnRust A Zero Dependency Interactive Rust Course with Dual Mode Walkthroughs"
date: "2027-01-01"
category: "Software Engineering"
summary: "Introduces learnrust.maxheinze.com—a zero-dependency interactive Rust learning platform mirroring The Book plus an Async Rust bonus chapter, with 21 chapters, 112 collapsible beginner walkthroughs, 84 quizzes, 44 Coding Lab tasks, and 5 milestone tests."
project: "LearnRust"
tags: ["Rust", "JavaScript", "EdTech", "Static Sites", "Cloudflare Pages", "UX"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

I wanted to be able to keep learning Rust anywhere—at home on a desktop, away from my desk, on a train, or on whatever device I happened to have with me—without caring whether that device could actually install and run `rustc`. That practical constraint shaped the whole project: a lightweight site I could open anywhere, sync progress across devices when I wanted to, and compile real Rust regardless of what the browser or hardware can do locally.

**[LearnRust](https://learnrust.maxheinze.com)** brings reading, quizzes, compiler practice, and a scratchpad into one fast, static web app—with **zero npm dependencies, zero frameworks, and zero build step**. The entire live site lives inside `public/`: plain HTML (`101` lines), CSS (`1,287` lines), vanilla JavaScript (`2,147` lines), and structured curriculum data files, all served directly on Cloudflare Pages. It is an independent, MIT-licensed project: the chapter arc is inspired by *The Rust Programming Language* ("The Book") and the fix-it exercises by *Rustlings*, while all lessons, quizzes, and Coding Lab tasks are original content.

---

## 1. Curriculum Structure: Built for Two Audiences at Once

A common trap in programming courses is pacing: write for complete beginners and experienced developers skim impatiently; write for veterans and newcomers hit a wall on ownership by Chapter 4.

To serve both without duplicating the site, every chapter in LearnRust follows the 20-chapter arc of *The Book* plus a bonus **Chapter 21 on Async Rust**, organized into 5 progressive parts:

* **21 Chapters (112 Sections):** Each section pairs a concise, scannable summary and focused code example with a collapsible **Beginner walkthrough**.
* **Concise vs. Guided Mode:** Walkthroughs stay collapsed by default for experienced readers (**Concise** mode) or expand all at once for newcomers (**Guided** mode)—so there are **112 beginner walkthroughs** ready when you want them and invisible when you do not.
* **84 Reinforcement Quiz Questions:** Four per chapter, with instant explanations and score tracking.
* **44 In-Browser Coding Lab Tasks:** 21 primary chapter exercises plus 23 extra tasks, featuring real `rustc` diagnostics, progressive hints, error-code coaching, and revealable solutions. Tasks run either in output-checking mode (`run`, verifying expected `stdout`) or test mode (`test`, compiling with `--test` to run `#[test]` assertions).
* **5 Milestone Knowledge Tests:** Cumulative checkpoints after Chapters 4, 8, 12, 16, and 20.

Every chapter walks through a predictable linear rhythm: **Lesson → Quiz → Coding Lab → Summary → Next**, with all progress saved automatically to `localStorage` alongside one-click **JSON export/import** backup.

---

## 2. Keeping Navigation Out of the Way

Long technical courses live or die on reading comfort. LearnRust keeps its chrome minimal:

* **Collapsible Breadcrumb Progress Rail:** The curriculum sidebar collapses into a slim vertical progress rail while keeping anchored shortcuts to the **Reference & Cheatsheet** and **Rust Scratchpad** one click away.
* **Dark & Light Themes:** Both themes keep syntax blocks and compiler output readable without pulling in external font or icon CDNs.
* **Zero Tracking by Default:** No analytics scripts, no mandatory accounts, and clear `Impressum` and `Datenschutz / Privacy` routes right in the footer.

---

## 3. A Small Detail Worth Fixing: Splitting Rust-Aware Key Takeaways

One of my favorite tiny bug fixes during the build happened inside the **Key Takeaways** sentence splitter. Naive splitting on `.`, `?`, and `!` happily shreds real Rust summaries:

* Abbreviations like `e.g.` break a sentence right in the middle.
* Ellipses (`...`) turn into empty bullet fragments.
* Inline Rust syntax—macros like `println!`, `vec!`, and the `?` error-propagation operator—looks like sentence-ending punctuation to a simple regex.

Protecting ellipses, common abbreviations, and inline `?`/`!` tokens before splitting kept takeaways crisp and readable across all 112 sections without pulling in an NLP library or rewriting the curriculum data by hand.

---

## Up Next

In **Part 2**, we dive into the runtime and security side of `learnrust.maxheinze.com`: how a static site compiles and runs real Rust code safely via `play.rust-lang.org`, separates compiler errors from runtime stderr, enforces a strict `Content-Security-Policy`, and adds optional cross-device sync using **Cloudflare Pages Functions + D1**.
