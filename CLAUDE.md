---
category: meta
status: active
tier: commitments
last-reviewed: YYYY-MM-DD
read-when: "at the start of every session, before any other doc"
---

# Project Instructions

These rules override defaults. **This is a fresh template** — fill the `_(fill at kickoff)_` blocks in your first session (see `KICKOFF.md`). **Before the first commit, run `git remote -v`:** if `origin` is the template's repo (the `template:` line of `docs/upstream.md`), stop and repoint it, because every session ends with a push (`KICKOFF.md` → First run).

## The Work Model — where the rules are

**The rules are `docs/CONTRIBUTING.md` → "The Work Model", and the live picture is `/system`, derived from `docs/` on every commit and never hand-maintained.** Work runs in phases, each a board in `docs/phases/` opened from its mode's template. **No board, no pen:** the first edit names the shape and opens its board (CONTRIBUTING § Session starters is the front door, rendered at `/system/method`). This file repeats none of that model; it holds what only it can say.

- **Chat levels — your tier→model mapping (fill at kickoff; the canon names tiers, never models):** high = [your strongest model / max effort] · standard = [your working model] · cheap = [a fast model, for mechanical stretches]. Boards declare tier words on their Levels line; this mapping is where the words meet a model.

## Workflow Rules

The phase lifecycle, the doc conventions and the trackers are `docs/CONTRIBUTING.md` and `docs/product-lifecycle.md` (a phase's opening, during, walkthrough and closing checklists). The rules below are this project's own; a line enters this file only by the entry test (`docs/product-lifecycle.md` → Closing a Phase → Review CLAUDE.md).

1. **Push back, don't just comply.** When there's a better approach, make the case — lead with a recommendation, not a menu.
2. **Never run `npm audit fix --force`.** In this dependency tree it "fixes" advisories by **downgrading Next.js to 9.x** — a pre-App-Router version from 2020 that cannot run this app. `npm audit fix` (without `--force`) is safe. See "A note on `npm audit`" below before acting on a vulnerability report.
3. **When the user points at an element on a page of this Next app, ask the inspector first.** A picker sends the element, not what it means in this design system. If they pinned it in `?inspect` mode, read `window.__inspectorPin` in the page. If they picked it in the preview or named it, call `await window.__inspector.pin(target)` there. `target` is an element, a selector matching one, or `{ selector, text }` with any part of its text, the picker's included. It resolves with `{ report, block }` without a reload, and leaves the page in `?inspect` mode, which Esc exits. Reason from the block, a pointer to the files, lines, pattern and tokens, and open what it names. `components/inspector/InspectorGate.tsx` says how.

## A note on `npm audit`

<!-- Delete this section once npm audit runs clean; it describes a real, current state, not a permanent rule. -->

A fresh `npm install` reports around a dozen **high** severity advisories. They are all transitive and none is a live exposure for this app:

- Most are the **ESLint chain** — a denial-of-service in a glob matcher used by a linter that only ever runs on your own machine.
- The rest are **inside Next.js's own bundled dependencies** (`postcss`, and `sharp`, which is only used by `next/image` — a component this template never imports).

They cannot currently be resolved from here. ESLint 10 breaks `eslint-plugin-react`, and the vulnerable packages are bundled inside `eslint-config-next`, so the fix belongs upstream. Dropping `eslint-config-next` would silence the report at the cost of the React and accessibility rules that catch real mistakes — a bad trade.

**What to do:** keep Next.js patched (`npm install next@latest` for patch and minor releases; that is what fixed the last real one). Re-check with `npm audit` after upstream releases. Do not force it.

## Stack

_(fill at kickoff — framework, language, styling, backend, dev-server command, test/lint/build commands. **Do NOT inherit the template's Next.js stack by default** — it hosts the `/system` dashboard, nothing more. Choose from the project's goals and a FRESH check of current tooling/hosting options and costs; state the reason for the choice in `decisions.md`. See KICKOFF.md step 3.)_

## Design & Code Conventions

_(fill at kickoff — the stack-neutral reuse-first + flag-new principles live in `docs/CONTRIBUTING.md` → Design & Code Conventions; add the concrete rules here: styling system, tokens, naming, accessibility baseline, any hard gates)_

## Key Docs

Every doc carries a `read-when` — the condition that pulls it open — and `/system/docs` lists them all by tier, the strategy shelf on `/system/strategy` with each doc's thesis. Read by trigger, not by list: the mode's orient set first (its section in CONTRIBUTING), then any doc whose `read-when` names the work. One pointer no frontmatter carries: `docs/decisions.md` is the institutional memory — scan its headings, open what the work touches.

## Strategic Context

_(fill at kickoff — the project's guiding thesis and priorities. Full strategy in `docs/strategy/`.)_

## Core Principles

_(fill at kickoff — foundational rules that shape decisions across the project, one line each, ending `→` the doc that explains it. The explanation lives in its home doc, not here.)_
