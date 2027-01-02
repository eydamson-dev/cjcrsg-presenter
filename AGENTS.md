# CJCRSG Presenter: guide for AI coding tools

A church presentation app (Electron, Svelte 3, TypeScript, Vite), forked from [FreeShow](https://github.com/ChurchApps/FreeShow).
The users are church volunteers who are not technical: fewer steps and plain words win over more options.

Keep this file to about one page. It is read in every session. Change it when something below stops being true.

## Words

| On the screen | In the code |
| --- | --- |
| Service | `project` |
| Song or presentation | `show` |
| Present page | `activePage` is `"show"` |
| Songs, Presentations (bottom tabs) | the `shows` drawer tab, open by kind |

Keep the code names and the `.show` files as they are, so updates from FreeShow can still be merged. Text is in
`public/lang/`: add or change it in `en.json`, `en_GB.json` and `en_ZM.json`. The other languages keep FreeShow's words.

## Where things are

Paths are in `src/frontend/` unless they start with `src/`. `components/` is short for `src/frontend/components/`.

| Looking for | Start at |
| --- | --- |
| Which panels a page has, left, middle and right | `MainLayout.svelte` |
| Present page: song and slide editors, list of words on the right | `components/present/` |
| Edit tools in the center (tabs, buttons with small windows) | `components/present/`: `ToolTabs.svelte`, `ToolButtons.svelte`, `SlideTools.svelte`, `SongTools.svelte`, `editButtons.ts`, `textTools.ts`; the tools of each item and of a file: `SlideItemTools.svelte`, `PictureTools.svelte`, `TimerTools.svelte`, `CommonTools.svelte`, `FileEditor.svelte` |
| What waits while the outputs are locked | `components/present/heldEdits.ts` |
| Tools at the top of the Bible page | `components/bible/BibleTools.svelte` |
| "On screen now" bar, "Layout" button | `components/present/OnScreenBar.svelte`, `presentLayout.ts` |
| Pictures of the outputs | `components/output/preview/` |
| What an output really shows | `components/output/Output.svelte`, `components/output/layers/` |
| Put a slide on the screen, clear it | `components/present/playSlide.ts`, `components/helpers/output.ts`, `components/output/clear.ts` |
| Service list, "Add to service", start screen | `components/show/Projects.svelte`, `components/service/` |
| Bottom drawer and its tabs | `components/drawer/`, `components/library/tabButtons.ts` |
| Bible page: Bibles, search, verses, right side; what is on the screen and what comes next (`showVerses.ts`) | `components/bible/` |
| AI chat beside the Bible: the instructions to the AI (`askBible.ts`), the chats, connecting an AI | `components/bible/chat/`, `src/electron/ai/llm/` |
| Songs and presentations: kind and icon (only `kinds.ts` decides), open tab, its button, moving | `components/library/` |
| Search field, "Also found" in the other tabs | `components/drawer/Drawer.svelte`, `AlsoFound.svelte`, `alsoFound.ts` |
| "New song" and "New presentation" buttons | `components/service/NewItemButtons.svelte`, `components/main/popups/createShow/newItem.ts` |
| "Search lyrics online" | `components/lyricsSearch/` |
| Editor for overlays, templates, media, audio | `components/edit/` (`editorPage.ts` opens and closes it) |
| Tools of a template and overlay (shared ones: `components/present/ItemTools.svelte`) | `components/edit/TemplateEditTools.svelte` |
| Slide drawing area, text style tools | `components/edit/editors/SlideEditor.svelte`, `components/edit/tools/BoxStyle.svelte`, `components/edit/scripts/textStyle.ts` |
| Pop-ups | `components/main/popups/`, listed in `utils/popup.ts` |
| Right-click menus | `components/context/` |
| Keyboard shortcuts | `utils/shortcuts.ts` |
| Guided tour | `components/guide/` |
| Buttons and fields to reuse | `components/inputs/Material*.svelte` |
| Icons | `values/icons.ts`, `values/customIcons.ts` |
| Settings pages | `components/settings/tabs/` |
| All app state | `stores.ts` (small per-user choices go in `special`) |
| Saving, undo | `utils/save.ts`, `components/helpers/history.ts` |
| Import from other programs | `converters/` |
| A PowerPoint that plays (read `docs/POWERPOINT.md` first) | `components/show/ppt/`, `src/electron/output/ppt/` |
| Calls between the window and Electron | `src/types/IPC/`, `IPC/main.ts`, `src/electron/IPC/` |
| Output windows, NDI, streaming | `src/electron/output/`, `src/electron/ndi/`, `src/electron/streaming/` |
| OBS, stage and remote | `utils/obsTalk.ts`, `utils/stageTalk.ts`, `utils/remoteTalk.ts`, `src/server/` |

## Rules from the owner

- A change shows on the screen at once when what is edited is on it, typed words too. A click that opens or selects something
  never changes the screen, and editing puts nothing new on it, except a background dropped on the Bible page.
  A verse accepted in the search of the Bible page is shown at once.
- Keep the integrations with other programs and equipment. The church uses OBS, NDI and more.
- The service list never folds away. Outputs are shown as pictures.
- The owner picks layout changes from sketches. What was accepted is in `docs/sketches/README.md`: read it before
  changing the Present page, the library or the service list.
- A sketch must look real: draw it on a screenshot or a hidden copy of the running app, with the app's own controls, colors,
  icons and words. No simple box drawings.
- No usage statistics. Do not bring back `utils/analytics.ts` when merging from FreeShow.

## From an idea to the app

- The owner says what to change. Ask what is missing, all at once, then sketch old and new side by side. Build nothing yet.
- When the owner accepts it, record it in the unfinished list in their words, and write the build plan at once, while you know the code:
  `plan.md` with its sketches, from `.claude/skills/start-build/plan-template.md`. Then mark it **Ready to build**.
- A plan and its sketches are always in the owner's Engineering vault, `Projects/CJCRSG-Presenter/plans/<name>/`, never only on this computer. The plan
  shows the sketches. This repository is public: a picture with song words or people of the church stays in the vault.
- The owner starts the build with `/start-build`. A script builds the plan in small sessions with unit tests. No long tests
  in the app: the owner confirms the work in a demo.
  One build is one branch and one pull request, however big it is.
- Only one pull request is open at a time, in every session. Before making a branch: `gh pr list --repo eydamson-dev/cjcrsg-presenter`. One is open:
  work on its branch, also for something else. Only an urgent bug gets its own.
- Work on a feature from the folder of its branch, never from `main`: `main` can have older instructions. Move there first.
  Only a clear bug or a wrong word is fixed right away.
- Always set the model and effort of subagents and new sessions yourself: the cheapest that does the task correctly.

## Sessions and unfinished work

The unfinished work is the `## Unfinished` list in the owner's Engineering vault, note `Projects/CJCRSG-Presenter.md`. In
Claude Code, the scripts in `.claude/hooks/` show it at the start and after a summary, and give a
reminder at 200,000 tokens. `autoCompactWindow` in `.claude/settings.json` makes the summary come at about 247,000.

- "Continue" means: pick up the unfinished work. If the list is empty, look for uncommitted changes, branches and open
  pull requests, say what you found, and ask.
- Update the item after each finished step, after a decision that matters later, and before you stop with work left. Write
  the goal, what is done, the owner's decisions in their own words, what failed, the next step, the branch and files. Keep
  the list under one page. Never remove an item of other work: only when it is done or the owner drops it.
- At the reminder, finish the step. If only a little is left, finish it here. Else update the list and offer a new session.
- Offer a new session when the owner changes the topic. Split big work into steps that each fit in one session.
- Read only the parts of files you need. Send long output to a file and read only the failures.

When the owner is away and asked to finish the job:

- At the reminder with work left: commit, update the list, start the next session yourself with `start_session`, and stop.
  Use the same folder and branch. In its task, name the item and say that the owner is away and these rules apply. It may
  start the one after it. If the start is refused, or there is no `start_session`, keep working in this session.
- Give each big step to one subagent, with the model and effort that fit it: a cheaper model and low effort for simple
  steps, the main model for design and hard bugs. Do small steps yourself. Only the main session writes the list.
- Explore and Plan subagents do not get this file. Put the rules they need in their task.

## Checks

```bash
node .claude/skills/start-build/check.mjs         # tests, types, lint, format: prints only what is new since main
node .claude/skills/start-build/check.mjs --app   # also the real build and the app test, only when the owner asks
node .claude/skills/start-build/app.mjs start     # a hidden copy of the app with test data, to look at your work
```

- The app test goes through a song. Extend `config/testing/start.test.ts` when the main steps change.
- FreeShow has about 200 old type errors, some failing tests and unformatted files. Leave them, and format only the files you change.
- The hidden copy cannot reach the desktop, the real data or the graphics card (that once crashed the PC): do not start one another way.
  `app.mjs run` goes through steps and makes pictures (`checker.md` has the helpers). One at a time, and `app.mjs stop` at the end.
- No CI for commits or pull requests. Every pull request raises the version in `package.json` and `package-lock.json` (small things —
  fixes and small features: the last number; big new things: the middle one — the owner: "its just a small feature", 2027-01-02) and
  writes its lines in `docs/CHANGELOG.md`. A release, only when the owner asks: `npm run release:tag` on the
  newest `main` runs the tests, then tags that version. Only a tag, or the button (Actions, Release, "Run workflow", no tests), starts
  GitHub, which builds a draft: `docs/RELEASE.md`. `install.sh` (Linux) and `install.ps1` (Windows) install it. No Mac version yet: no Mac to test on.
- This is the owner's own fork: no account, signing or store entry of FreeShow in the builds.
- `npm run build` rewrites `public/index.html`. Never commit that change: the dev server then shows a blank page.
- `npm start` runs the app for development. It stops whatever is using port 3000.
- Do not test with the real data in `Documents/CJCRSG Presenter`. Use a copy, with its own `--user-data-dir`.

## Traps in the code

- `$: a = $store.x`, followed by a `$:` that changes that store, leaves `a` old. Return the value from the function that
  changes the store.
- A closing `transition:` keeps the old screen alive next to the new one.
- In new components, style class names and not bare tags like `p {}`.
- `translateText()` without `$dictionary` runs once and does not follow a change of language.
- Two windows load the same page. The main one has `.top`; the other is an output.
