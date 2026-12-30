---
title: Search lyrics online
branch: feat/lyrics-search
description: "Build plan (2026-12-27): search lyrics online."
tags: [project, ui]
---

<!-- Copy this to plan.md, next to the accepted sketches, in the vault: `Projects/CJCRSG-Presenter/plans/<name>/`. Write it right after the
owner accepted, while you still know the code and every decision: each session of the build sees only this file, its sketches and the code
named here. `build.mjs --check <folder>` finds gaps. The vault needs the description and the tags. -->

## Pictures

The accepted sketches, for the owner to look at: `![What it shows](sketch.png)`, each with the steps it belongs to. The build does not read this part.

## Owner

The goal and every decision, in the owner's own words, also what they did not want. What you decided yourself, marked as yours.

## Rules

Only what matters for this work and is not in `AGENTS.md`: traps you met, what must stay as it is.

## Acceptance

One row for each thing the owner accepted, small enough to see in one or two pictures. Also: what happens without a result, with real
content, and what must not change. "How to see it" are the steps in the app, from the start.

| Row | What was accepted | Sketch | How to see it in the app |
| --- | --- | --- | --- |
| A1 | An empty song has the link "Search lyrics online" | 22-link.png | Add to service, New song |
| A2 | Closing the window makes no song | - | Search in the library, press the link, press X |

## Steps

All of the work, also when it is big: one plan is one pull request. As few steps as possible: one step is one commit that a small session can do (up to about 8 files and 600 new lines). A step that only waits for
another one belongs in it. Sonnet with medium effort is the normal choice, Opus with high only for a hard design, Haiku only for words.

<!-- Work that began in another way: a step that is built already has only "covers" and "- done: <commit>". Its rows are checked too. -->

### 1. The search window

- model: sonnet
- effort: medium
- covers: A1, A2
- files: `src/frontend/components/lyricsSearch/LyricsSearch.svelte`, `public/lang/en.json`
- code: `src/frontend/components/present/SongEditor.svelte#script`, `src/frontend/utils/popup.ts:1-40`, `src/types/Main.ts#Popups`
- commit: feat: search lyrics online

What to build, and where it goes. Names of new files, functions and texts. Which existing control or function to use.
The parts named in `code` are given to the session (whole file, lines, a name, or for Svelte `#script`, `#markup`, `#style`): name
everything it has to change or copy, and nothing else.

**Tests:** what the tests must prove.

**Get these right:** what is easy to do wrong here.
