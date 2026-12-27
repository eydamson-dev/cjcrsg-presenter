---
name: start-build
description: Build what the owner has decided and recorded in the Unfinished list. Only the owner starts it, by typing /start-build.
argument-hint: "[item to build, empty for everything that is ready]"
disable-model-invocation: true
---

# Build what was decided

The owner decides first (questions, sketches, a yes) and then runs this. Running it is the go-ahead to build.
Item named by the owner, if any: $ARGUMENTS

## 1. Find the work

- Read the `## Unfinished` list (`AGENTS.md` says where it is). Take the items marked **Ready to build**, or only the one the
  owner named. Add what was decided in this conversation and is not recorded yet: record it first, in the owner's words.
- Never build something that is still being discussed, or that another session is building.
- Nothing is ready: say what is still open for each item, and stop.
- A decision is missing: ask everything at once, before starting. Never guess what the owner wants.

## 2. Say it, then start

In a few lines: what will be built, and the model and effort of the orchestrator with the reason. Do not ask again.

## 3. Orchestrate, do not code

- Start one new session as the orchestrator (`start_session`, `user_asked`, its own worktree from `main`), so the build does not
  carry this whole conversation. Orchestrate here instead when this conversation is still short, or when there is no
  `start_session`. A fix of a few lines needs no session and no subagent: do it here.
- Its task holds: the items and the owner's words, the paths of the accepted sketches, the files to start at, the rules and
  traps that matter, what done means, and sections 3 to 6 of this skill.
- Subagents write the code. Give each one the exact files, one at a time where they touch the same files. Do not start one
  for something that takes a few steps. For a fix, reuse the one that knows the files.
- Mark the item **Building** in the list, with the branch.

**Always set the model and the effort yourself**, for subagents and for sessions. Never leave the default. Correct output comes
first, then the lowest use of tokens: take the cheapest that will do the task correctly.

| Task | Model | Effort |
| --- | --- | --- |
| Wording, formatting, copying pictures, running checks | Haiku | low |
| Normal code and tests | Sonnet | medium |
| Hard design, or a bug that Sonnet could not solve | Opus | high |
| Orchestrator | Opus | medium |

## 4. Check

- Read the changes, and look at the real app with test data (never the owner's data). Compare it with each accepted sketch and
  with the owner's words, also for an empty list, a long list and a small window.
- Run the checks in `AGENTS.md`. Never skip one to save tokens.
- Send mistakes back to be fixed, and check again. A subagent's report is not proof.
- Stay quiet until it is done or the owner is needed. No updates about small steps.

## 5. Changes while it is being built

The owner says what they want in either session. Sort it, and tell them in one line what you did with it:

- **A change to what is being built:** record it and pass it to the orchestrator. If it changes the look a lot, sketch it first while
  the rest goes on.
- **A bug in the new work:** pass it on. It is fixed before the result is shown.
- **Something new:** not in this build. Decide and sketch it meanwhile. It waits for the next `/start-build`.
- **"Stop":** stop the build, commit what is finished on its branch, and note where it stands.
- **An urgent bug in the app** (it would hurt a service): first, on its own branch and pull request.

## 6. Show the result

- Push the branch and open the pull request. The owner tests it before the merge: offer to open the app from the branch, with a copy
  of the data, next to their own app. Merge only when they have tested it and say "merge". "Update my app" is not a yes to merge: ask.
- Show pictures of the real app next to the accepted sketches. Say in plain words what works, what was not checked, what differs
  from the sketch, and each model and effort that was used.
- Add the accepted sketches to `docs/sketches/`, and mark the item **Waiting for the owner** in the list, with the pull request.
- Before the merge, changes and bugs in the new work go into the same pull request. Something new waits.
- After the merge, remove the item from the list. A bug found later is fixed right away in its own small pull request, without a
  sketch.
