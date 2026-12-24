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
2. **Clear an `npm audit` report with patched versions, never with `--force`.** A copy starts with none. When one appears, run `npm install next@16`, then plain `npm audit fix`. `--force` installs versions outside the ranges in `package.json`, and here it has downgraded Next.js to a 2020 release that cannot run this app.
3. **When the user points at an element on a page of this Next app, ask the inspector first.** A picker sends the element, not what it means in this design system. If they pinned it in `?inspect` mode, read `window.__inspectorPin` in the page. If they picked it in the preview or named it, call `await window.__inspector.pin(target)` there. `target` is an element, a selector matching one, or `{ selector, text }` with any part of its text, the picker's included. It resolves with `{ report, block }` without a reload, and leaves the page in `?inspect` mode, which Esc exits. Reason from the block, a pointer to the files, lines, pattern and tokens, and open what it names. `components/inspector/InspectorGate.tsx` says how.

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
